import type { TextBuffers } from '$lib/buffers/textBuffers';
import { decodeIfText } from '$lib/collab/sharedFiles';
import type { FileChangesEvent } from '$lib/files/changes/fileChanges';
import type { FileOperationEvent } from '$lib/files/changes/fileOperations';
import { pathOfFileUri } from '$lib/files/identity/fileUris';
import { fileService } from '$lib/files/service/fileService';
import { keepBothMerge } from './keepBothMerge';
import { isMirrored, signsOfBuiltPdf } from './mirrorFilter';
import { MirrorDisk, OWN_CHANGE_MS, type MirrorDiskDeps } from './mirrorDisk';
import { pairMoves, type MovedIn, type MovedOut } from './mirrorMoves';
import { planMirror, type MirrorAction, type RecordedEntry } from './mirrorPlan';
import { MirrorRecords, under } from './mirrorRecords';
import type { MirrorRemote, RemoteChange, RemoteConnectionState, RemoteEntry } from './mirrorRemote';
import { offlineCopyPath } from './offlineCopyPath';
import { SharedPathsReport, type SharedPaths } from './sharedPathsReport';

export type MirrorWorkspace = MirrorDiskDeps & {
	buffers: TextBuffers;
	/** the main PDF and other compile output the remote does not have yet */
	buildOutput(rel: string): boolean;
	/** files deleted outside the app: delete them on the remote too? */
	confirmRemoteDelete(paths: string[]): Promise<boolean>;
	onConnection(state: RemoteConnectionState, error?: string): void;
	/** the paths still downloading, each time they change */
	onDownloading(paths: ReadonlySet<string>): void;
	/** what the remote has, each time it changes; null once the folder follows it no more */
	onSharedPaths(shared: SharedPaths | null): void;
	/** local text lost to the remote's; it was saved at `copy` */
	onConflictCopy(path: string, copy: string): void;
	onError(code: string): void;
};

const TREE_SETTLE_MS = 300;
const DOWNLOADS_AT_ONCE = 3;

/** keeps a folder on disk and a remote project equal both ways: texts through the folder's buffers, the tree through the file layer */
export class BidirectionalFsMirror {
	private readonly disk: MirrorDisk;
	private readonly records: MirrorRecords;
	private chain: Promise<void> = Promise.resolve();
	private offs: (() => void)[] = [];
	private treeTimer: ReturnType<typeof setTimeout> | null = null;
	private ownTimer: ReturnType<typeof setTimeout> | null = null;
	private stopped = false;
	private stopping: Promise<void> | null = null;
	private busy = 0;
	private readonly downloading = new Set<string>();
	private readonly waiting: (() => Promise<void>)[] = [];
	private downloadsRunning = 0;
	private idleWaiters: (() => void)[] = [];
	private readonly shared: SharedPathsReport;
	private markFilled = () => {};
	/** the remote's texts are in the folder for the first time, or it stopped before that */
	readonly filled = new Promise<void>((resolve) => (this.markFilled = resolve));

	constructor(
		private readonly ws: MirrorWorkspace,
		readonly remote: MirrorRemote
	) {
		this.disk = new MirrorDisk(ws);
		this.shared = new SharedPathsReport(remote, ws.onSharedPaths);
		this.records = new MirrorRecords(this.disk.abs('.texpile/mirror').replace(/\\/g, '/'));
	}

	async start(): Promise<void> {
		await this.records.load();
		this.ws.buffers.overlapMerge = keepBothMerge;
		this.offs = [fileService.onDidRunOperation((e) => this.onOperation(e)), fileService.onDidFilesChange((e) => this.onFilesChange(e))];
		await this.remote.start(
			{
				onChange: (change) => void this.queue(() => this.applyRemote(change)),
				onConnected: () => void this.queue(() => this.reconcile(true)),
				onConnection: (state, error) => this.ws.onConnection(state, error),
				onSynced: (id, text) => this.records.setBase(id, text),
				onConflict: (id, local) => void this.queue(() => this.saveAside(id, local)),
				onError: (code) => this.ws.onError(code)
			},
			{ doc: this.ws.buffers.shared, awareness: this.ws.buffers.awareness }
		);
		if (this.remote.online) await this.queue(() => this.reconcile(true));
		this.ws.onDownloading(this.downloading);
	}

	/** every caller waits for the last write: the folder is deleted next */
	stop(): Promise<void> {
		return (this.stopping ??= this.stopAndFlush());
	}

	private async stopAndFlush(): Promise<void> {
		this.stopped = true;
		this.markFilled();
		for (const off of this.offs) off();
		if (this.treeTimer) clearTimeout(this.treeTimer);
		if (this.ownTimer) clearTimeout(this.ownTimer);
		this.waiting.length = 0;
		this.downloading.clear();
		this.ws.onDownloading(this.downloading);
		for (const resolve of this.idleWaiters.splice(0)) resolve();
		this.shared.close();
		this.ws.buffers.overlapMerge = null;
		this.remote.stop();
		await this.records.close();
	}

	/** one change at a time, in the order they came */
	private queue(work: () => Promise<void>): Promise<void> {
		this.busy++;
		this.chain = this.chain.then(async () => {
			try {
				if (this.stopped) return;
				await work();
			} catch (error) {
				// offline, the reconcile after the reconnect does it again
				if (this.remote.online) this.ws.onError(error instanceof Error ? error.message : String(error));
			} finally {
				this.busy--;
				this.shared.update();
			}
		});
		return this.chain;
	}

	/** edits, file operations or review lines the remote has not confirmed */
	unconfirmed(): boolean {
		if (this.busy > 0 || this.treeTimer || this.remote.hasUnsentReview()) return true;
		return this.remote.entries().some((entry) => {
			const text = entry.kind === 'doc' ? this.remote.boundText(entry.id) : null;
			const base = text ? this.records.baseNow(entry.id) : undefined;
			return text !== null && base !== undefined && text.toString().replace(/\r\n?/g, '\n') !== base;
		});
	}

	private entryAt(path: string): RemoteEntry | undefined {
		return this.remote.entries().find((entry) => entry.path === path);
	}

	private mirrored(rel: string): boolean {
		return isMirrored(rel, !!this.entryAt(rel), this.ws.buildOutput);
	}

	// the folder and the remote side by side: at the start, after a reconnect, and after the folder changed outside the app
	private async reconcile(full: boolean): Promise<void> {
		try {
			await this.compareSides(full);
		} finally {
			this.markFilled();
		}
	}

	private async compareSides(full: boolean): Promise<void> {
		const remote = this.remote.entries();
		const remotePaths = new Map(remote.map((entry) => [entry.path, entry]));
		const onDisk = new Set<string>();
		const local = await this.disk.scan((rel) => onDisk.add(rel) && isMirrored(rel, remotePaths.has(rel), this.ws.buildOutput));
		for (const path of [...local.keys()])
			if (!remotePaths.has(path) && signsOfBuiltPdf(path).some((sign) => onDisk.has(sign))) local.delete(path);
		const recorded = this.records.all();
		const localHashes = new Map<string, string>();
		for (const entry of remote) {
			if (entry.kind !== 'file' || local.get(entry.path) !== 'file') continue;
			localHashes.set(entry.path, full ? await this.remote.hashOf(await this.disk.readBytes(entry.path)) : (entry.hash ?? ''));
		}
		const changedLocally = new Set<string>();
		const ids = new Set(remote.map((entry) => entry.id));
		for (const [id, was] of recorded) {
			if (ids.has(id) || !local.has(was.path) || was.kind === 'folder') continue;
			if (await this.changedSince(id, was)) changedLocally.add(was.path);
		}
		const movedLocally = await this.findLocalMoves(remote, recorded, local);
		const actions = planMirror({ remote, recorded, local, localHashes, changedLocally, movedLocally });
		const removals = actions.filter((a): a is MirrorAction & { do: 'removeRemote' } => a.do === 'removeRemote');
		const files = removals.filter((a) => a.entry.kind !== 'folder').map((a) => a.entry.path);
		const removeAllowed = !this.remote.readOnly && (files.length <= 1 || (await this.ws.confirmRemoteDelete(files)));
		// one action the remote refuses does not hold back the rest; the first failure is reported once at the end
		let failure: unknown = null;
		for (const action of actions) {
			try {
				await this.apply(action, removeAllowed);
			} catch (error) {
				failure ??= error;
			}
		}
		if (failure) throw failure;
	}

	// a file moved or renamed outside the app: gone from its path, the same content at a new one
	private async findLocalMoves(
		remote: RemoteEntry[],
		recorded: Map<string, RecordedEntry>,
		local: Map<string, 'file' | 'dir'>
	): Promise<Map<string, string>> {
		const out: MovedOut[] = [];
		for (const entry of remote) {
			if (entry.kind === 'folder' || !recorded.has(entry.id) || local.has(entry.path)) continue;
			const key = entry.kind === 'file' ? entry.hash : await this.records.baseOf(entry.id);
			if (key !== undefined) out.push({ id: entry.id, path: entry.path, key: (entry.kind === 'file' ? 'f:' : 'd:') + key });
		}
		if (!out.length) return new Map();
		const known = new Set([...remote.map((entry) => entry.path), ...[...recorded.values()].map((was) => was.path)]);
		const into: MovedIn[] = [];
		for (const [path, kind] of local) {
			if (kind !== 'file' || known.has(path)) continue;
			const bytes = await this.disk.readBytes(path).catch(() => null);
			if (!bytes || bytes.length > this.remote.maxFileBytes) continue;
			const text = decodeIfText(bytes);
			into.push({ path, keys: [`f:${await this.remote.hashOf(bytes)}`, ...(text === null ? [] : [`d:${text.replace(/\r\n?/g, '\n')}`])] });
		}
		return pairMoves(out, into);
	}

	private async changedSince(id: string, was: { kind: string; path: string; hash?: string }): Promise<boolean> {
		const bytes = await this.disk.readBytes(was.path).catch(() => null);
		if (!bytes) return false;
		if (was.kind === 'file') return (await this.remote.hashOf(bytes)) !== was.hash;
		return decodeIfText(bytes)?.replace(/\r\n?/g, '\n') !== (await this.records.baseOf(id));
	}

	private async apply(action: MirrorAction, removeAllowed: boolean): Promise<void> {
		const readOnly = this.remote.readOnly;
		switch (action.do) {
			case 'moveLocal':
				await this.disk.move(action.from, action.to);
				this.records.move(action.from, action.to);
				return;
			case 'bind':
				return this.bindDoc(action.entry, await this.records.baseOf(action.entry.id));
			case 'fetch':
				return this.fetch(action.entry, action.keepLocal);
			case 'record':
				return this.records.record(action.entry);
			case 'upload':
				if (!readOnly) await this.upload(action.path);
				return;
			case 'removeLocal':
				return this.removeLocal(action.path);
			case 'moveRemote':
				if (!readOnly) await this.moveRemoteEntry(action.entry, action.to);
				return;
			case 'removeRemote':
				if (removeAllowed) return this.removeRemote(action.entry.path);
				// kept on the remote: the folder takes it back
				this.records.forget(action.entry.id);
				return this.fetch(action.entry, false, true);
		}
	}

	private async moveRemoteEntry(entry: RemoteEntry, to: string): Promise<void> {
		const base = entry.kind === 'doc' ? await this.records.baseOf(entry.id) : undefined;
		await this.moveRemote(entry.path, to);
		const moved = this.remote.entries().find((e) => e.id === entry.id);
		if (moved?.kind !== 'doc') return;
		this.remote.unbindText(moved.id);
		await this.bindDoc(moved, base);
	}

	private async bindDoc(entry: RemoteEntry, base: string | undefined): Promise<void> {
		const buffers = this.ws.buffers;
		const rel = buffers.keys.canonical(entry.path);
		const bound = this.remote.boundText(entry.id);
		const there = await this.disk.exists(entry.path);
		if (bound && there && bound === buffers.text(rel)) return this.records.record(entry);
		// gone from disk with its text still held: the remote's text comes back in a fresh one
		if (!there) {
			this.remote.unbindText(entry.id);
			buffers.drop(rel);
			await this.disk.makeEmptyFile(entry.path);
		}
		const text = await buffers.ensure(rel);
		if (!text || this.stopped) return;
		await this.remote.bindText(entry, text, base);
		this.records.record(entry);
	}

	// `fresh`: the folder's copy is gone for good, so no recorded base may turn its absence into a deletion
	private async fetch(entry: RemoteEntry, keepLocal = false, fresh = false): Promise<void> {
		if (entry.kind === 'folder') {
			await this.disk.makeFolder(entry.path);
			return this.records.record(entry);
		}
		if (entry.kind === 'doc') return this.bindDoc(entry, fresh ? undefined : await this.records.baseOf(entry.id));
		if (keepLocal && (await this.disk.exists(entry.path))) {
			const copy = offlineCopyPath(entry.path, (p) => !!this.entryAt(p));
			await this.disk.copy(entry.path, copy);
			this.ws.onConflictCopy(entry.path, copy);
		}
		this.enqueueDownload(entry);
	}

	/** resolves once every queued file is on disk */
	whenDownloaded(): Promise<void> {
		if (!this.downloading.size) return Promise.resolve();
		return new Promise((resolve) => this.idleWaiters.push(resolve));
	}

	// a file appears when its bytes are written; the folder opens before they arrive
	private enqueueDownload(entry: RemoteEntry): void {
		if (this.downloading.has(entry.path)) return;
		this.downloading.add(entry.path);
		this.ws.onDownloading(this.downloading);
		this.waiting.push(async () => {
			try {
				if (this.stopped) return;
				await this.disk.writeBytes(entry.path, await this.remote.download(entry));
				this.records.record(entry);
			} catch (error) {
				if (this.remote.online && !this.stopped) this.ws.onError(error instanceof Error ? error.message : String(error));
			} finally {
				this.downloading.delete(entry.path);
				this.ws.onDownloading(this.downloading);
				this.downloadsRunning--;
				this.pumpDownloads();
			}
		});
		this.pumpDownloads();
	}

	private pumpDownloads(): void {
		while (this.downloadsRunning < DOWNLOADS_AT_ONCE && this.waiting.length) {
			this.downloadsRunning++;
			void this.waiting.shift()!();
		}
		if (!this.downloading.size) {
			for (const resolve of this.idleWaiters.splice(0)) resolve();
		}
	}

	private async upload(rel: string): Promise<void> {
		if (!this.mirrored(rel)) return;
		if (!this.entryAt(rel)) for (const sign of signsOfBuiltPdf(rel)) if (await this.disk.exists(sign)) return;
		const stat = await this.disk.stat(rel);
		if (!stat.exists) return;
		if (stat.isDirectory) {
			const made = await this.remote.createFolder(rel);
			if (made) this.records.record(made);
			return this.settleTree();
		}
		const existing = this.entryAt(rel);
		if (existing?.kind === 'doc' || existing?.kind === 'folder') return;
		if (this.shared.tooLarge(rel, stat.size)) return this.ws.onError('too-large');
		const bytes = await this.disk.readBytes(rel);
		if (existing?.hash && existing.hash === (await this.remote.hashOf(bytes))) return this.records.record(existing);
		const made = await this.remote.write(rel, bytes);
		if (!made) return;
		if (made.kind !== 'doc') return this.records.record(made);
		const text = decodeIfText(bytes);
		await this.bindDoc(made, text === null ? undefined : text.replace(/\r\n?/g, '\n'));
	}

	private async removeLocal(rel: string): Promise<void> {
		for (const entry of this.remote.entries()) if (under(entry.path, rel) && entry.kind === 'doc') this.remote.unbindText(entry.id);
		await this.disk.trash(rel);
		for (const [id, was] of this.records.all()) if (under(was.path, rel)) this.records.forget(id);
	}

	private async removeRemote(rel: string): Promise<void> {
		if (!this.entryAt(rel)) return;
		await this.remote.remove(rel);
		for (const [id, was] of this.records.all()) if (under(was.path, rel)) this.records.forget(id);
	}

	private async applyRemote(change: RemoteChange): Promise<void> {
		const { entry } = change;
		this.shared.update();
		if (change.type === 'added') {
			if (entry.kind === 'file' && (await this.disk.exists(entry.path))) {
				const hash = await this.remote.hashOf(await this.disk.readBytes(entry.path));
				if (hash === entry.hash) return this.records.record(entry);
			}
			return this.fetch(entry);
		}
		if (change.type === 'removed') {
			// a replaced file is a new entry at the same path
			if (this.entryAt(entry.path)) return this.records.forget(entry.id);
			return this.removeLocal(entry.path);
		}
		if ((await this.disk.exists(change.from)) && !(await this.disk.exists(entry.path))) await this.disk.move(change.from, entry.path);
		this.records.move(change.from, entry.path);
	}

	private async saveAside(id: string, local: string): Promise<void> {
		const path = this.remote.entries().find((entry) => entry.id === id)?.path ?? this.records.get(id)?.path;
		if (!path) return;
		const copy = offlineCopyPath(path, (p) => !!this.entryAt(p));
		await this.disk.writeText(copy, local);
		this.ws.onConflictCopy(path, copy);
	}

	// the app's own changes, made in the tree, by an editor or a tool
	private onOperation(e: FileOperationEvent): void {
		if (this.stopped || this.remote.readOnly) return;
		const rel = this.disk.rel(pathOfFileUri(e.resource));
		const target = e.target ? this.disk.rel(pathOfFileUri(e.target)) : null;
		if (!rel || this.disk.isOwn(rel) || (target && this.disk.isOwn(target))) return;
		if (e.isOperation('write')) {
			const entry = this.entryAt(rel);
			if (entry?.kind === 'doc' || !this.mirrored(rel)) return;
			this.disk.markOwn(rel);
			void this.queue(() => this.upload(rel));
			return;
		}
		this.disk.markOwn(rel, ...(target ? [target] : []));
		if (e.isOperation('create') || e.isOperation('copy')) void this.queue(() => this.upload(rel));
		else if (e.isOperation('delete')) void this.queue(() => this.removeRemote(rel));
		else if (e.isOperation('move') && target) void this.queue(() => this.moveRemote(rel, target));
	}

	private async moveRemote(from: string, to: string): Promise<void> {
		if (!this.entryAt(from)) return this.upload(to);
		if (!isMirrored(to, false, this.ws.buildOutput)) return this.removeRemote(from);
		await this.remote.move(from, to);
		this.records.move(from, to);
	}

	// changes from outside the app: an agent, a terminal, another program
	private onFilesChange(e: FileChangesEvent): void {
		if (this.stopped || this.remote.readOnly) return;
		const disk = this.disk;
		let heardOwn = false;
		function outside(uris: typeof e.rawAdded): string[] {
			const rels = uris.map((uri) => disk.rel(pathOfFileUri(uri))).filter((rel): rel is string => !!rel);
			const others = rels.filter((rel) => !disk.isOwn(rel));
			if (others.length < rels.length) heardOwn = true;
			return others;
		}
		for (const rel of outside(e.rawUpdated)) {
			const entry = this.entryAt(rel);
			if (entry?.kind === 'file') void this.queue(() => this.upload(rel));
		}
		const added = outside(e.rawAdded).filter((rel) => this.mirrored(rel));
		const deleted = outside(e.rawDeleted).filter((rel) => [...this.records.all().values()].some((was) => under(was.path, rel)));
		if (added.length || deleted.length) this.settleTree();
		else if (heardOwn) this.recheckAfterOwnWindow();
	}

	// a program that writes a path right after the mirror did is taken for the mirror: look again once the window is over
	private recheckAfterOwnWindow(): void {
		if (this.ownTimer) return;
		this.ownTimer = setTimeout(() => {
			this.ownTimer = null;
			this.settleTree();
		}, OWN_CHANGE_MS + 500);
	}

	private settleTree(): void {
		if (this.treeTimer) clearTimeout(this.treeTimer);
		this.treeTimer = setTimeout(() => {
			this.treeTimer = null;
			void this.queue(() => this.reconcile(false));
		}, TREE_SETTLE_MS);
	}
}
