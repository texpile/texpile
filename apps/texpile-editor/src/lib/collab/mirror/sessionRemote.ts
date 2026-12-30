import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import { MAX_BINARY_BYTES, contentHash } from '../sharedFiles';
import { gitBlobHash } from '$lib/overleaf/mirror/gitBlobHash';
import type { MirrorBuffers, MirrorRemote, MirrorRemoteEvents, RemoteConnectionState, RemoteEntry } from '$lib/mirror/mirrorRemote';
import { awaitsHash, changesBetween, entriesOfSession, entryOfFile, sessionEntryId, type SessionFile } from './sessionEntries';
import { CommentLogBridge } from './commentLogBridge';
import { commentLogOf } from '../session';
import { SessionPresence } from './sessionPresence';
import { TextBridge } from './textBridge';

/** what the remote asks of the guest connection; the guest controller of a window is one */
export type SessionGuest = {
	readonly status: 'idle' | 'joining' | 'online' | 'reconnecting' | 'ended';
	readonly joined: boolean;
	readonly hostOnline: boolean;
	readonly joinError: string;
	readonly endedReason: string;
	readonly hashesOffered: boolean;
	/** a shared project, which lists binaries by git blob sha */
	readonly cloud: boolean;
	readonly link: { readonly viewOnly: boolean };
	readonly files: readonly SessionFile[];
	readonly sessionDoc: Y.Doc | null;
	readonly awareness: Awareness | null;
	/** the end of this side of the session, whatever state it is in */
	reset(): void;
	onStateChange(cb: () => void): () => void;
	ytextFor(rel: string): Y.Text | null;
	fetchFile(rel: string): Promise<Uint8Array>;
	uploadFile(rel: string, bytes: Uint8Array): void;
	requestFileOp(op: 'rename' | 'delete', from: string, to?: string): void;
};

const OP_WAIT_MS = 15_000;
const POLL_MS = 50;
const HASH_WAIT_MS = 20_000;
const DELIVERY_DOUBT_MS = 30_000;

function under(path: string, dir: string): boolean {
	return path === dir || path.startsWith(dir + '/');
}

/** a shared session as the remote side of a mirror folder */
export class SessionRemote implements MirrorRemote {
	readonly maxFileBytes = MAX_BINARY_BYTES;

	/** a Can view link: the server drops what this side sends, so the folder only follows */
	get readOnly(): boolean {
		return this.guest.link.viewOnly;
	}

	/** the relay gives no receipt: an edit from just before the connection dropped may not have reached the host */
	hasUnsentReview(): boolean {
		return this.connection !== 'online:' && Date.now() - this.lastEditAt < DELIVERY_DOUBT_MS;
	}
	private lastEditAt = 0;
	private events: MirrorRemoteEvents | null = null;
	private buffers: MirrorBuffers | null = null;
	private presence: SessionPresence | null = null;
	private presenceDoc: Y.Doc | null = null;
	private comments: CommentLogBridge | null = null;
	private offs: (() => void)[] = [];
	private readonly bridges = new Map<string, TextBridge>();
	private readonly emptyFolders = new Set<string>();
	private snapshot: RemoteEntry[] = [];
	private available = false;
	private connection: string | null = null;
	private hashDeadline = 0;
	private stopped = false;
	private starting = true;
	private recheck: ReturnType<typeof setTimeout> | null = null;
	private readonly sent = new Map<string, { rev: number; hash: string }>();

	constructor(private readonly guest: SessionGuest) {}

	get online(): boolean {
		return this.available;
	}

	/** the session is there to read from: joined, and the host's hashes in */
	private get ready(): boolean {
		return this.guest.joined && !!this.guest.sessionDoc && !this.stopped && this.hashesIn();
	}

	private hashesIn(): boolean {
		if (Date.now() > this.hashDeadline) return true;
		return !this.guest.files.some((f) => awaitsHash(f, this.guest.hashesOffered) && this.known(f) === undefined);
	}

	// the hash of a file this window sent, until the host's own arrives
	private known(file: SessionFile): string | undefined {
		const sent = this.sent.get(file.rel);
		return sent && sent.rev === file.rev ? sent.hash : undefined;
	}

	hashOf(bytes: Uint8Array): Promise<string> {
		return this.guest.cloud ? gitBlobHash(bytes) : contentHash(bytes);
	}

	async start(events: MirrorRemoteEvents, buffers: MirrorBuffers): Promise<void> {
		this.events = events;
		this.buffers = buffers;
		this.hashDeadline = Date.now() + HASH_WAIT_MS;
		this.offs = [this.guest.onStateChange(() => this.refresh())];
		this.refresh();
		this.starting = false;
	}

	stop(): void {
		if (this.stopped) return;
		this.stopped = true;
		if (this.recheck) clearTimeout(this.recheck);
		for (const off of this.offs) off();
		this.presence?.destroy();
		this.comments?.close();
		for (const bridge of this.bridges.values()) bridge.close();
		this.bridges.clear();
		this.guest.reset();
	}

	entries(): RemoteEntry[] {
		return this.available ? this.snapshot : [];
	}

	private currentEntries(): RemoteEntry[] {
		return entriesOfSession(this.guest.files, this.emptyFolders, this.guest.hashesOffered, (f) => this.known(f));
	}

	private stateOf(): [RemoteConnectionState, string | undefined] {
		const guest = this.guest;
		if (guest.status === 'ended') return ['offline', guest.endedReason || 'ended'];
		if (guest.status === 'idle') return ['offline', guest.joinError || 'ended'];
		if (!guest.joined) return ['connecting', undefined];
		if (guest.status === 'reconnecting') return ['reconnecting', 'network'];
		if (!guest.hostOnline) return ['reconnecting', 'host-gone'];
		return [this.ready ? 'online' : 'connecting', undefined];
	}

	// the guest's state or manifest moved: the connection as the mirror sees it, and what changed in the tree
	private refresh(): void {
		if (this.stopped || !this.events) return;
		const [state, error] = this.stateOf();
		const key = `${state}:${error ?? ''}`;
		if (key !== this.connection) {
			this.connection = key;
			this.events.onConnection(state, error);
		}
		const ready = this.ready && this.guest.hostOnline;
		const joinedNow = this.guest.joined && !!this.guest.sessionDoc;
		if (!joinedNow) {
			this.ending();
			return;
		}
		this.ensurePresence();
		if (this.available) {
			const next = this.currentEntries();
			const changes = changesBetween(this.snapshot, next);
			this.snapshot = next;
			for (const change of changes) this.events.onChange(change);
			return;
		}
		if (!ready) {
			// the host's hashes stop being waited for after a while
			if (!this.recheck && !this.hashesIn()) this.recheck = setTimeout(() => ((this.recheck = null), this.refresh()), HASH_WAIT_MS / 4);
			return;
		}
		this.available = true;
		this.snapshot = this.currentEntries();
		if (!this.starting) this.events.onConnected();
	}

	// the session is over for this window: the texts stay in the folder, nothing carries them any more
	private ending(): void {
		if (!this.available && !this.bridges.size) return;
		this.available = false;
		this.snapshot = [];
		this.presence?.destroy();
		this.presence = null;
		this.presenceDoc = null;
		this.comments?.close();
		this.comments = null;
		for (const bridge of this.bridges.values()) bridge.close();
		this.bridges.clear();
	}

	private ensurePresence(): void {
		const doc = this.guest.sessionDoc;
		const awareness = this.guest.awareness;
		if (!doc || !awareness || !this.buffers || this.presenceDoc === doc) return;
		this.presence?.destroy();
		this.comments?.close();
		this.presenceDoc = doc;
		this.comments = new CommentLogBridge(commentLogOf(this.buffers.doc), commentLogOf(doc));
		this.presence = new SessionPresence({ doc: this.buffers.doc, awareness: this.buffers.awareness }, { doc, awareness }, () =>
			this.bridges.values()
		);
	}

	async bindText(entry: RemoteEntry, text: Y.Text, base: string | undefined): Promise<void> {
		this.unbindText(entry.id);
		const remote = this.guest.ytextFor(entry.path);
		if (!remote || !this.available) return;
		const bridge = new TextBridge(
			text,
			remote,
			(synced) => {
				this.lastEditAt = Date.now();
				this.events?.onSynced(entry.id, synced);
			},
			() => this.readOnly
		);
		this.bridges.set(entry.id, bridge);
		const merge = bridge.join(base);
		if (merge.conflict) this.events?.onConflict(entry.id, merge.localText);
		this.presence?.bridgesChanged();
	}

	unbindText(id: string): void {
		const bridge = this.bridges.get(id);
		if (!bridge) return;
		bridge.close();
		this.bridges.delete(id);
		this.presence?.bridgesChanged();
	}

	boundText(id: string): Y.Text | null {
		return this.bridges.get(id)?.local ?? null;
	}

	/** every text's report of what both sides agree on goes out before a folder closes */
	flushBases(): void {
		for (const bridge of this.bridges.values()) bridge.flush();
	}

	async download(entry: RemoteEntry): Promise<Uint8Array> {
		if (entry.kind === 'doc') {
			const text = this.guest.ytextFor(entry.path);
			return new TextEncoder().encode(text?.toString() ?? '');
		}
		return this.guest.fetchFile(entry.path);
	}

	async write(path: string, bytes: Uint8Array): Promise<RemoteEntry | null> {
		await this.untilOnline();
		const before = this.guest.files.find((f) => f.rel === path);
		const hash = await this.hashOf(bytes);
		this.guest.uploadFile(path, bytes);
		await this.until(() => {
			const now = this.guest.files.find((f) => f.rel === path);
			return !!now && (!before || now.rev !== before.rev || now.kind !== before.kind || now.hash === hash);
		});
		const made = this.guest.files.find((f) => f.rel === path);
		if (!made) return null;
		if (made.kind === 'binary') this.sent.set(path, { rev: made.rev, hash });
		this.refresh();
		return entryOfFile(made, made.hash ?? hash);
	}

	async createFolder(path: string): Promise<RemoteEntry | null> {
		// a folder is real for the host once a file lands in it
		this.emptyFolders.add(path);
		this.refresh();
		return { id: sessionEntryId('d', path), kind: 'folder', path };
	}

	async move(from: string, to: string): Promise<void> {
		await this.untilOnline();
		this.guest.requestFileOp('rename', from, to);
		await this.until(() => this.guest.files.some((f) => under(f.rel, to)) && !this.guest.files.some((f) => under(f.rel, from)));
		this.emptyFolders.delete(from);
		this.refresh();
	}

	async remove(path: string): Promise<void> {
		await this.untilOnline();
		for (const entry of this.snapshot) if (under(entry.path, path) && entry.kind === 'doc') this.unbindText(entry.id);
		if (this.guest.files.some((f) => under(f.rel, path))) {
			this.guest.requestFileOp('delete', path);
			await this.until(() => !this.guest.files.some((f) => under(f.rel, path)));
		}
		this.emptyFolders.delete(path);
		this.refresh();
	}

	private untilOnline(): Promise<void> {
		return this.until(() => this.guest.status === 'online' && this.guest.hostOnline, 30_000);
	}

	private async until(done: () => boolean, limitMs = OP_WAIT_MS): Promise<void> {
		for (let waited = 0; waited < limitMs; waited += POLL_MS) {
			if (this.stopped) throw new Error('offline');
			if (done()) return;
			await new Promise((resolve) => setTimeout(resolve, POLL_MS));
		}
		if (!done()) throw new Error('timeout');
	}
}
