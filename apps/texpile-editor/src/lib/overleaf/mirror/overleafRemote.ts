import type * as Y from 'yjs';
import { SEED_ORIGIN } from '$lib/collab/sharedFiles';
import type { MirrorBuffers, MirrorRemote, MirrorRemoteEvents, RemoteChange, RemoteEntry } from '$lib/mirror/mirrorRemote';
import type { OverleafJoinedProject, OverleafJoinProjectResponse, OverleafPermission } from '../native/overleafTypes';
import { OverleafConnection } from '../project/overleafConnection';
import { OverleafFileOps } from '../project/overleafFileOps';
import { OverleafPresence } from '../project/overleafPresence';
import { setOverleafRootDoc } from '../build/overleafCompile';
import { downloadFile, overleafRequest } from '../project/overleafRoutes';
import { OverleafTree, type OverleafEntity } from '../project/overleafTree';
import { OverleafReview } from '../review/overleafReview';
import { isTracking } from '../review/reviewTracking';
import { DISK_LOG_ORIGIN } from '$lib/comments/logOrigins';
import { OverleafDocLink, OverleafDocTooLargeError } from '../ot/overleafDocLink';
import type { OverleafSocket } from '../ot/overleafSocket';
import { gitBlobHash } from './gitBlobHash';
import { reviewDocsOf } from './mirrorReviewDocs';
import { UnsentReviewLines } from './unsentReviewLines';

const LINK_ORIGIN = 'overleaf-link';
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
function takesLocalLines(transaction: Y.Transaction): boolean {
	return transaction.origin !== DISK_LOG_ORIGIN;
}
const TREE_EVENTS = ['reciveNewDoc', 'reciveNewFile', 'reciveNewFolder', 'removeEntity', 'reciveEntityRename', 'reciveEntityMove'];

// a link made while offline holds this until the first connection
const OFFLINE: OverleafSocket = { publicId: '', emit: () => Promise.reject(new Error('network')), on: () => () => {} };

function entryOf(entity: OverleafEntity): RemoteEntry {
	return entity.kind === 'file' ? { id: entity.id, kind: 'file', path: entity.path, hash: entity.hash } : { ...entity };
}

/** an Overleaf project as the remote side of a mirror folder */
export class OverleafRemote implements MirrorRemote {
	readonly maxFileBytes = MAX_UPLOAD_BYTES;
	private connection: OverleafConnection | null = null;
	private joined: OverleafJoinProjectResponse | null = null;
	private tree = new OverleafTree([]);
	private readonly fileOps: OverleafFileOps;
	private readonly links = new Map<string, OverleafDocLink>();
	private readonly texts = new Map<string, Y.Text>();
	private presence: OverleafPresence | null = null;
	private events: MirrorRemoteEvents | null = null;
	private unsubscribe: (() => void)[] = [];
	private reconnecting = false;
	private stopped = false;
	private review: OverleafReview | null = null;
	private reviewLog: Y.Array<string> | null = null;
	private wake: (() => void) | null = null;
	private unsent: UnsentReviewLines | null = null;
	private unwatchUnsent: (() => void) | null = null;
	private onReviewError: (code: string) => void = () => {};
	private reviewless = false;

	constructor(
		readonly projectId: string,
		private readonly userId: string,
		/** typing goes out as tracked changes while this holds, whatever the project's own setting says */
		private readonly trackEdits: () => boolean = () => false
	) {
		this.fileOps = new OverleafFileOps(projectId, this.tree);
	}

	get permission(): OverleafPermission | null {
		return this.joined?.permissionsLevel ?? null;
	}

	/** false until the first join says otherwise, so edits made offline wait to be sent */
	get readOnly(): boolean {
		return this.permission === 'readOnly';
	}

	get online(): boolean {
		return !!this.connection && !this.connection.closed && !this.reconnecting;
	}

	get project(): OverleafJoinedProject | null {
		return this.joined?.project ?? null;
	}

	idOfPath(path: string): string | undefined {
		return this.tree.byPath(path)?.id;
	}

	/** `path`'s `from`..`to` becomes `insert` as a tracked change; false when the doc is not open here */
	suggestEdit(path: string, from: number, to: number, insert: string): boolean {
		if (this.reviewless) return false;
		const id = this.idOfPath(path);
		return !!id && (this.links.get(id)?.suggestEdit(from, to, insert) ?? false);
	}

	/** the main document Overleaf compiles, as a path */
	get rootDocPath(): string | undefined {
		const id = this.joined?.project.rootDoc_id;
		return id ? this.tree.byId(id)?.path : undefined;
	}

	async setRootDoc(path: string): Promise<void> {
		const id = this.idOfPath(path);
		if (!id || !this.joined || this.joined.project.rootDoc_id === id) return;
		const before = this.joined.project.rootDoc_id;
		// set first: the room's echo of this change is then no change
		this.joined.project.rootDoc_id = id;
		await setOverleafRootDoc(this.projectId, id).catch((error) => {
			if (this.joined) this.joined.project.rootDoc_id = before;
			throw error;
		});
	}

	/** another window changed the project's main document; `path` is where it sits */
	onRootDocChanged: (path: string) => void = () => {};

	/** the server keeps no comments or tracked changes, so typing goes out plain */
	onNoReview: () => void = () => {};

	/** every local edit has reached Overleaf, so a compile there builds what the folder holds */
	async settled(): Promise<void> {
		for (let waited = 0; waited < 5000; waited += 50) {
			if (!this.online || [...this.links.values()].every((link) => link.settled)) return;
			await new Promise((resolve) => setTimeout(resolve, 50));
		}
	}

	hashOf(bytes: Uint8Array): Promise<string> {
		return gitBlobHash(bytes);
	}

	/** resolves after the first try; offline, it keeps trying and reports onConnected once it is in */
	async start(events: MirrorRemoteEvents, buffers: MirrorBuffers): Promise<void> {
		this.events = events;
		this.presence = new OverleafPresence(
			buffers.doc,
			buffers.awareness,
			{
				textOf: (id) => this.boundText(id),
				docIdOf: (text) => [...this.links.keys()].find((id) => this.boundText(id) === text) ?? null
			},
			'own'
		);
		events.onConnection('connecting');
		try {
			this.adopt(await OverleafConnection.open(this.projectId));
			events.onConnection('online');
		} catch (error) {
			events.onConnection('reconnecting', error instanceof Error ? error.message : 'network');
			void this.reconnect();
		}
	}

	/** the project's comments and tracked changes follow `log`, and what is done to the log goes to Overleaf */
	attachReview(log: Y.Array<string>, onError: (code: string) => void): void {
		this.reviewLog = log;
		this.onReviewError = onError;
		this.unsent = new UnsentReviewLines(log);
		this.stopUnsentWatch();
		this.unwatchUnsent = this.unsent.watch(takesLocalLines);
		this.startReview();
	}

	hasUnsentReview(): boolean {
		return (this.unsent?.lines().length ?? 0) > 0;
	}

	detachReview(): void {
		this.stopUnsentWatch();
		this.review?.stop();
		this.review = null;
		this.reviewLog = null;
	}

	private stopUnsentWatch(): void {
		this.unwatchUnsent?.();
		this.unwatchUnsent = null;
	}

	private startReview(): void {
		const connection = this.connection;
		if (!this.reviewLog || !this.joined || !connection || this.review || this.stopped) return;
		this.review = new OverleafReview(
			this.projectId,
			this.reviewLog,
			reviewDocsOf({
				links: this.links,
				pathOf: (id) => this.tree.byId(id)?.path,
				textOf: (id) => this.boundText(id),
				isDoc: (path) => this.tree.byPath(path)?.kind === 'doc'
			}),
			this.joined.project,
			(code) => this.onReviewError(code),
			{
				takes: takesLocalLines,
				unsent: this.unsent ?? undefined,
				onNoReview: () => {
					this.reviewless = true;
					this.onNoReview();
				}
			}
		);
		this.unsubscribe.push(...this.review.listen(connection));
		this.stopUnsentWatch();
		void this.review.start();
	}

	stop(): void {
		if (this.stopped) return;
		this.stopped = true;
		this.detachReview();
		for (const off of this.unsubscribe) off();
		for (const link of this.links.values()) link.destroy();
		this.links.clear();
		this.presence?.destroy();
		this.connection?.close();
	}

	entries(): RemoteEntry[] {
		return this.tree.entities().map(entryOf);
	}

	async bindText(entry: RemoteEntry, text: Y.Text, base: string | undefined): Promise<void> {
		this.unbindText(entry.id);
		const link = new OverleafDocLink({
			ytext: text,
			docId: entry.id,
			socket: this.connection ?? OFFLINE,
			origin: LINK_ORIGIN,
			ignoreOrigins: [SEED_ORIGIN],
			base,
			readOnly: () => this.readOnly,
			tracked: () =>
				!this.reviewless &&
				(this.trackEdits() ||
					(!!this.joined && isTracking(this.joined.project.trackChangesState, this.userId, this.joined.permissionsLevel))),
			userId: this.userId,
			onRanges: () => this.review?.rangesChanged(),
			onSynced: (server) => this.events?.onSynced(entry.id, server),
			onConflict: (local) => this.events?.onConflict(entry.id, local),
			onError: (error) => {
				if (error instanceof OverleafDocTooLargeError) this.events?.onError('too-large');
			}
		});
		this.links.set(entry.id, link);
		this.texts.set(entry.id, text);
		if (this.online) await link.join().catch(() => {});
		this.presence?.docsChanged();
	}

	unbindText(id: string): void {
		this.links.get(id)?.destroy();
		this.links.delete(id);
		this.texts.delete(id);
	}

	boundText(id: string): Y.Text | null {
		return this.texts.get(id) ?? null;
	}

	async download(entry: RemoteEntry): Promise<Uint8Array> {
		if (entry.kind === 'file') return downloadFile(this.projectId, entry.id);
		const res = await overleafRequest({ method: 'GET', path: `/Project/${this.projectId}/doc/${entry.id}/download`, accept: 'bytes' });
		return res.bytes ?? new Uint8Array();
	}

	// the tree takes each change at once; the room's echo of it then changes nothing
	async write(path: string, bytes: Uint8Array): Promise<RemoteEntry | null> {
		const made = await this.fileOps.upload(path, bytes);
		if (!made) return null;
		const name = path.slice(path.lastIndexOf('/') + 1);
		if (made.kind === 'doc') this.tree.addDoc(made.folderId, { _id: made.id, name });
		else {
			const stale = this.tree.byPath(path);
			if (stale?.kind === 'file') this.tree.remove(stale.id);
			this.tree.addFile(made.folderId, { _id: made.id, name, hash: await gitBlobHash(bytes) });
		}
		const entity = this.tree.byId(made.id);
		return entity ? entryOf(entity) : null;
	}

	async createFolder(path: string): Promise<RemoteEntry | null> {
		const id = await this.fileOps.ensureFolder(path);
		const entity = this.tree.byId(id);
		return entity ? entryOf(entity) : null;
	}

	async move(from: string, to: string): Promise<void> {
		const entity = this.tree.byPath(from);
		await this.fileOps.rename(from, to);
		if (!entity) return;
		const cut = to.lastIndexOf('/');
		const folder = this.tree.byPath(cut === -1 ? '' : to.slice(0, cut));
		if (folder) this.tree.move(entity.id, folder.id);
		this.tree.rename(entity.id, to.slice(cut + 1));
	}

	async remove(path: string): Promise<void> {
		const entity = this.tree.byPath(path);
		await this.fileOps.remove(path);
		if (!entity) return;
		for (const inside of this.tree.entities()) if (inside.path === path || inside.path.startsWith(path + '/')) this.unbindText(inside.id);
		this.tree.remove(entity.id);
	}

	private adopt(connection: OverleafConnection): void {
		const rootBefore = this.joined?.project.rootDoc_id;
		this.connection = connection;
		this.joined = connection.joined;
		this.tree.reset(this.joined.project.rootFolder);
		const root = this.rootDocPath;
		if (rootBefore && rootBefore !== this.joined.project.rootDoc_id && root) this.onRootDocChanged(root);
		for (const off of this.unsubscribe) off();
		this.unsubscribe = [
			...TREE_EVENTS.map((name) => connection.on(name, (...args) => this.applyTreeEvent(name, args))),
			connection.on('toggle-track-changes', (state) => {
				if (this.joined) this.joined.project.trackChangesState = state as OverleafJoinedProject['trackChangesState'];
			}),
			connection.on('rootDocUpdated', (docId) => {
				if (!this.joined) return;
				if (docId === this.joined.project.rootDoc_id) return;
				this.joined.project.rootDoc_id = docId as string;
				const path = this.rootDocPath;
				if (path) this.onRootDocChanged(path);
			}),
			connection.on('disconnect', () => void this.reconnect())
		];
		if (this.review) this.unsubscribe.push(...this.review.listen(connection));
		else this.startReview();
		this.presence?.setSocket(connection, this.joined.publicId);
	}

	private applyTreeEvent(name: string, args: unknown[]): void {
		const [a, b] = args as [string, never];
		const before = name === 'removeEntity' || name.startsWith('reciveEntity') ? this.tree.byId(a) : undefined;
		if (name === 'reciveNewDoc') this.tree.addDoc(a, b);
		else if (name === 'reciveNewFile') this.tree.addFile(a, b);
		else if (name === 'reciveNewFolder') this.tree.addFolder(a, b);
		else if (name === 'removeEntity') this.tree.remove(a);
		else if (name === 'reciveEntityRename') this.tree.rename(a, b);
		else if (name === 'reciveEntityMove') this.tree.move(a, b);
		const change = this.changeOf(name, args, before);
		if (change) this.events?.onChange(change);
	}

	private changeOf(name: string, args: unknown[], before: OverleafEntity | undefined): RemoteChange | null {
		if (name === 'removeEntity') {
			if (before) this.unbindText(before.id);
			return before ? { type: 'removed', entry: entryOf(before) } : null;
		}
		const id = name.startsWith('reciveEntity') ? (args[0] as string) : (args[1] as { _id: string })._id;
		const after = this.tree.byId(id);
		if (!after) return null;
		if (!before) return { type: 'added', entry: entryOf(after) };
		return before.path === after.path ? null : { type: 'moved', entry: entryOf(after), from: before.path };
	}

	/** after a sign-in: the next try starts now instead of at the end of its wait */
	retryNow(): void {
		this.wake?.();
	}

	private async reconnect(): Promise<void> {
		if (this.stopped || this.reconnecting) return;
		this.reconnecting = true;
		this.events?.onConnection('reconnecting');
		for (let attempt = 0; !this.stopped; attempt++) {
			await new Promise<void>((resolve) => {
				const timer = setTimeout(resolve, Math.min(1000 * 2 ** attempt, 30_000));
				this.wake = () => {
					clearTimeout(timer);
					resolve();
				};
			});
			this.wake = null;
			if (this.stopped) return;
			try {
				const connection = await OverleafConnection.open(this.projectId);
				if (this.stopped) return connection.close();
				this.adopt(connection);
				for (const [id, link] of [...this.links]) {
					if (this.tree.byId(id)) await link.rejoin(connection).catch(() => {});
					else this.unbindText(id);
				}
				this.reconnecting = false;
				this.review?.resync();
				this.events?.onConnection('online');
				this.events?.onConnected();
				return;
			} catch (error) {
				const code = error instanceof Error ? error.message : 'network';
				this.events?.onConnection(code === 'signed-out' || code === 'forbidden' ? 'offline' : 'reconnecting', code);
			}
		}
	}
}
