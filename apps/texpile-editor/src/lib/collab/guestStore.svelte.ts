// Guest-side session controller: joins with a share code, mirrors the shared doc reactively
// for SessionView. Guests never touch the filesystem — everything lives in the Y.Doc and the
// blob channel.

import { announceFilesArrived } from '$lib/editor/visual/fileAccess';
import * as Y from 'yjs';
import { deriveSessionKeys } from './e2e/keys';
import { isValidShareCode } from './e2e/shareCode';
import { GuestCloudLink, joinTimeoutMs, joinTransport } from './guestCloudLink.svelte';
import { CollabSession, commentLogOf, manifestOf, locksOf, metaOf, textOf, type PeerInfo, type ManifestEntry } from './session';
import { GhostDirs } from './guestGhostDirs';
import { GuestPdf } from './guestPdf.svelte';
import { GuestFileCache } from './guestFileCache';
import { GuestControlRequests } from './guestControlRequests';
import { GuestFileFetches } from './guestFileFetches';
import { readHostMeta, type FolderCommands } from './guestHostMeta';
import { guestFilesOf, liveManifestEntries, type GuestFile } from './guestFiles';
import { presenceIdentity } from './identity';
import { GuestSyncRequests } from './guestSyncRequests';
import { GuestVersionRequests } from './guestVersionRequests';
import { manifestMoves } from './manifestMoves';
import { LocalFork } from './localFork';
import { RelayTransport, type Transport } from './transport';
import { forgetJoinCode, rememberJoinCode, type JoinTarget } from './joinLink.svelte';
import type { SharedCompileIntel } from './editSession';
import type { SharedParseContext } from './parse/parseContext';
import { MAX_CLOUD_FRAME_BYTES, type ControlPayload, type PreviewPayload } from './protocol';
import { isJoinRejection } from './session';

class GuestCollabController {
	status = $state<'idle' | 'joining' | 'online' | 'reconnecting' | 'ended'>('idle');

	/**
	 * The relay has stamped at least one frame as coming from the AUTHENTICATED host.
	 *
	 * A connected socket proves nothing: the relay accepts the connection and only then checks
	 * the join proof, so a wrong code reached 'online' for a moment. Anything watching status
	 * alone mounted the whole workspace and tore it down again a beat later.
	 */
	hostSeen = $state(false);

	/** connected AND answered by the host: the point where a workspace can safely mount. */
	get joined(): boolean {
		return (this.status === 'online' || this.status === 'reconnecting') && this.hostSeen;
	}

	private noteHost(): void {
		if (!this.hostSeen && this.session?.hostId != null) {
			this.hostSeen = true;
			this.changed();
		}
	}

	private stateChange = new Set<() => void>();

	/** the connection or the host's description of the session moved; returns the unsubscribe */
	onStateChange = (cb: () => void): (() => void) => (this.stateChange.add(cb), () => this.stateChange.delete(cb));

	private changed = () => this.stateChange.forEach((cb) => cb());

	/** the name of the host's folder */
	folderName = $state('');
	/** the host fills in the content hash of every binary it lists */
	hashesOffered = $state(false);
	/** the session is a shared project */
	cloud = $state(false);
	readonly link = new GuestCloudLink();
	private fileFetches = new GuestFileFetches();
	/** why the session ended, for the goodbye screen. */
	endedReason = $state<'host-ended' | 'relay-closed' | 'quota' | 'error' | ''>('');
	joinError = $state('');
	/** the version a host-outdated or app-outdated join error names */
	joinErrorVersion = $state('');
	hostOnline = $state(true);
	files = $state<GuestFile[]>([]);
	peers = $state<PeerInfo[]>([]);
	readonly pdfCopy = new GuestPdf();
	refreshPdfView = this.pdfCopy.refresh;
	pdfName = $state('');
	// bumped on every manifest/lock change; the editor keys its binding on it (mirrors the host's manifestRev)
	rev = $state(0);
	// bumped when a host-served file (image) arrives, so fileUrl() callers re-render
	imageRev = $state(0);
	// the host's parsed compile products (aux numbers + diagnostics), from the session meta map
	compileIntel = $state<SharedCompileIntel | null>(null);
	parseContext = $state.raw<SharedParseContext | null>(null);
	folderSnippets = $state<string | null>(null);
	folderCommands = $state.raw<FolderCommands>({});
	/** a shared project's room, the same each time it is opened with this link */
	projectRoom: string | null = null;
	/** the host's main file, manifest-relative */
	hostMainFile = $state<string | null>(null);
	hostCompiling = $state(false);
	/** the host is streaming a live Typst preview; the pane shows it instead of the pushed PDF */
	typstPreviewOffered = $state(false);
	/** the raw preview page the host shipped (blob 'typst-page'); null until asked for and answered */
	previewPage = $state<string | null>(null);
	/** the remote preview pane wires this; host-origin preview frames land here */
	onPreviewFrame: ((p: PreviewPayload) => void) | null = null;
	/** a file moved on the host, whoever moved it; tabs, text and caret follow it as for a move made here */
	onMove: ((from: string, to: string) => void) | null = null;
	/** WorkspaceView wires this: this guest clicked the streamed preview and the host's tinymist
	 *  resolved it to a source position (manifest-relative file, zero-based line). */
	onTypstJump: ((p: { file: string; line: number }) => void) | null = null;
	/** the name this guest joined with - the identity peers see, and what comments sign as */
	selfName = $state('');
	private previewPageAsked = false;
	private fileCache = new GuestFileCache(() => {
		this.imageRev++;
		announceFilesArrived();
	});
	/** subscribers to host -> guest LSP traffic; a set because each open .typ editor has a transport */
	private control = new GuestControlRequests((p) => this.session?.sendControl(p));

	private doc: Y.Doc | null = null;
	/** where the visual editor's changes are made before they join the shared doc */
	fork: LocalFork | null = null;
	private session: CollabSession | null = null;
	private transport: Transport | null = null;
	private seenPdfRev = 0;
	/** a compile made here keeps its problems until somebody else compiles */
	private compileIntelRaw: unknown;
	private requestedPdfRev = 0;
	private joinTimer: ReturnType<typeof setTimeout> | null = null;
	// fired when the shared file set changes; the guest's WorkspaceProvider re-scans off this
	private fileWatchers = new Set<() => void>();
	// guest-local empty folders (git model: a folder is nothing until a file lands inside it).
	// They live only in this tree view; the first file created inside reaches the host and makes
	// the folder real, at which point the ghost is pruned.
	private ghostState = new GhostDirs(() => this.notifyTree());

	/** subscribe to file-tree changes (the CRDT manifest); returns an unsubscribe. */
	subscribe(cb: () => void): () => void {
		this.fileWatchers.add(cb);
		return () => this.fileWatchers.delete(cb);
	}

	get awareness() {
		return this.session?.awareness ?? null;
	}

	async join(target: JoinTarget, name: string): Promise<void> {
		const { code, cloud } = target;
		// also bail while reconnecting: a second join would build a fresh transport and orphan the old
		// one (its backoff loop keeps running), leaking a socket
		if (this.busy) return;
		this.joinError = '';
		if (!isValidShareCode(code)) {
			this.joinError = 'invalid-code';
			return;
		}
		this.status = 'joining';
		this.changed();
		rememberJoinCode(target);
		this.link.joined(target);
		try {
			const keys = await deriveSessionKeys(code);
			const transport = joinTransport(target, keys, () => this.fileFetches.any);
			this.begin(transport, keys.contentKey, name, cloud ? MAX_CLOUD_FRAME_BYTES : undefined);
			this.projectRoom = cloud ? keys.roomId : null;
			transport.connect();

			// belt-and-braces: the relay now closes with a specific code for a bad join, but if it's
			// unreachable entirely we'd otherwise spin — surface a timeout. Cleared on connect/teardown.
			this.joinTimer = setTimeout(() => {
				if (this.status === 'joining') {
					this.joinError = cloud ? 'cloud-unavailable' : 'no-session';
					this.leave();
				}
			}, joinTimeoutMs(cloud));
		} catch (e) {
			forgetJoinCode();
			this.status = 'idle';
			this.joinError = e instanceof Error ? e.message : String(e);
		}
	}

	/** a session whose host runs in this page: the demo's sample folder */
	joinInPage(transport: Transport, key: CryptoKey): void {
		if (!this.busy) this.begin(transport, key, '');
	}

	/** go on under another link of the same shared project, with the doc and its editors as they are */
	async switchLink(code: string): Promise<void> {
		if (!this.session || !(this.transport instanceof RelayTransport)) return;
		const keys = await deriveSessionKeys(code);
		this.session.rekey(keys.contentKey);
		this.transport.move(keys.roomId, keys.joinProof);
		this.projectRoom = keys.roomId;
		const { server } = this.link;
		rememberJoinCode({ code, cloud: true, server });
		this.link.joined({ code, server });
	}

	private get busy(): boolean {
		return this.status === 'joining' || this.status === 'online' || this.status === 'reconnecting';
	}

	private begin(transport: Transport, key: CryptoKey, name: string, maxFrameBytes?: number): void {
		this.selfName = presenceIdentity('guest', 0, name).name;
		const doc = new Y.Doc();
		const fork = new LocalFork(doc);
		const session = new CollabSession({
			doc,
			transport,
			key,
			role: 'guest',
			user: presenceIdentity('guest', doc.clientID, name),
			maxFrameBytes,
			events: {
				onPeersChange: (peers) => {
					this.peers = [...peers.values()];
					this.noteHost();
					this.changed();
				},
				onBlob: (blobName, rev, bytes) => {
					if (blobName === 'typst-page') {
						this.previewPage = new TextDecoder().decode(bytes);
					} else if (blobName === 'pdf') {
						this.seenPdfRev = Math.max(this.seenPdfRev, rev);
						this.pdfCopy.showShared(rev, bytes);
					} else if (blobName.startsWith('f:')) {
						if (!this.fileFetches.settle(blobName, bytes)) this.fileCache.receive(blobName.slice(2), rev, bytes);
					}
				},
				onPreview: (p) => this.onPreviewFrame?.(p),
				onControl: (payload, from) => {
					if (from === session.hostId && this.versions.take(payload)) return;
					if (this.syncRequests.take(payload)) return;
					if (payload.kind === 'typst-jump') this.onTypstJump?.(payload);
					else if (payload.kind === 'lsp-result' || payload.kind === 'lsp-notify') {
						for (const h of this.control.handlers) h(payload);
					}
				},
				onStatus: (s) => {
					if (s === 'connected') {
						this.clearJoinTimer();
						this.status = 'online';
						this.hostOnline = true;
					} else if (s === 'disconnected') {
						if (this.status === 'online') this.status = 'reconnecting';
					} else if (s === 'host-gone') this.hostOnline = false;
					else if (s === 'host-back') this.hostOnline = true;
					this.changed();
				},
				onRole: (role) => this.link.toldRole(role),
				onSessionEnd: (reason, detail) => {
					this.clearJoinTimer();
					// a join-time rejection (unknown code, full room) is a join failure, not a
					// mid-session end — surface it on the join form instead of the goodbye screen
					if (isJoinRejection(reason)) {
						this.joinError = reason === 'full' ? 'session-full' : reason === 'no-session' && this.cloud ? 'link-removed' : reason;
						this.joinErrorVersion = detail ?? '';
						if (this.cloud) this.link.keepForJoinForm(this.selfName);
						this.teardown(false);
						this.status = 'idle';
					} else {
						this.endedReason = reason;
						this.status = 'ended';
						this.teardown(false);
					}
					this.changed();
				}
			}
		});

		const refresh = () => this.refreshFromDoc();
		manifestOf(doc).observe(refresh);
		locksOf(doc).observe(refresh);
		metaOf(doc).observe(() => this.onMeta());

		this.doc = doc;
		this.fork = fork;
		this.session = session;
		this.transport = transport;
		session.setSuggesting(this.suggesting);
		session.setAuthor(this.author);
	}

	private refreshFromDoc(): void {
		if (!this.doc) return;
		this.noteHost();
		const moves = manifestMoves(
			this.files.map((f) => f.rel),
			manifestOf(this.doc)
		);
		const out = guestFilesOf(this.doc);
		this.ghostState.prune(out);
		this.files = out;
		// bump the rebind key only when the shared SET changed (a file added/removed/became shared),
		// not on a lock flip: that just updates `files`, and the editor's read-only state live-flips
		// through it, so remounting would needlessly drop the guest's caret and undo history
		const sig = out.map((f) => `${f.rel}:${f.kind}`).join('|');
		if (sig !== this.lastManifestSig) {
			this.lastManifestSig = sig;
			this.rev++;
		}
		// before the watchers: the tree refresh they start closes an open file it no longer lists
		for (const [from, to] of moves) this.onMove?.(from, to);
		for (const cb of this.fileWatchers) cb();
		this.changed();
	}
	private lastManifestSig = '';

	private notifyTree(): void {
		this.rev++;
		for (const cb of this.fileWatchers) cb();
	}

	get ghostDirs(): string[] {
		return this.ghostState.list();
	}

	/** the shared files and the guest's own empty folders, each with the host's revision of its bytes */
	manifestRevisions(): Map<string, number> {
		const revisions = new Map<string, number>(this.ghostState.list().map((dir) => [dir, -1]));
		if (this.doc) for (const [rel, e] of liveManifestEntries(this.doc)) revisions.set(rel, e.rev ?? 0);
		return revisions;
	}

	addGhostDir = (rel: string): void => this.ghostState.add(rel);

	/** true when rel was a ghost (handled locally); false means it's a real, host-side entry. */
	dropGhostDir = (rel: string): boolean => this.ghostState.drop(rel);

	/** true when rel was a ghost and got renamed locally. */
	renameGhostDir = (from: string, to: string): boolean => this.ghostState.rename(from, to);

	/** ask the host (the only disk-writer) to rename/delete; the manifest brings the result back. */
	requestFileOp = this.control.fileOp;

	/** the session's comment log, which the host keeps on its disk */
	get sharedComments(): Y.Array<string> | null {
		return this.doc ? commentLogOf(this.doc) : null;
	}

	/**
	 * Ask for the raw preview page. Asked once per session normally; `again` retries after a
	 * failed attach, covering the host whose preview task was not up when the first ask arrived
	 * (it does not answer rather than answering wrongly).
	 */
	requestPreviewPage(again = false): void {
		if (this.previewPageAsked && !again) return;
		this.previewPageAsked = true;
		this.session?.requestBlob('typst-page');
	}

	/** one hop of the preview relay, up to the host. */
	sendPreview = (p: PreviewPayload): void => this.session?.sendPreview(p);

	private onMeta(): void {
		if (!this.doc || !this.session) return;
		const host = readHostMeta(this.doc);
		this.typstPreviewOffered = host.typstPreviewOffered;
		this.hostMainFile = host.mainFile;
		this.hostCompiling = host.compiling;
		// everyone in a shared project compiles their own
		if (!host.cloud) this.pdfName = host.pdfName;
		// a rev we haven't seen means we missed the broadcast (joined late / was offline): ask once.
		// requestedPdfRev guards against a re-request storm if the meta map churns.
		if (host.pdfRev > this.seenPdfRev && host.pdfRev > this.requestedPdfRev) {
			this.requestedPdfRev = host.pdfRev;
			this.pdfCopy.expectShared(host.pdfRev);
			this.session.requestBlob('pdf');
		}
		const intel = metaOf(this.doc).get('compileIntel');
		if (host.compileIntel && intel !== this.compileIntelRaw) this.compileIntel = host.compileIntel;
		this.compileIntelRaw = intel;
		this.folderSnippets = host.folderSnippets;
		this.folderName = host.folderName;
		this.hashesOffered = host.hashesOffered;
		this.cloud = host.cloud;
		this.changed();
		if (JSON.stringify(host.folderCommands) !== JSON.stringify(this.folderCommands)) this.folderCommands = host.folderCommands;
		if (JSON.stringify(host.parseContext) !== JSON.stringify(this.parseContext)) this.parseContext = host.parseContext;
	}

	private clearJoinTimer(): void {
		if (this.joinTimer) clearTimeout(this.joinTimer);
		this.joinTimer = null;
	}

	get pdf(): ArrayBuffer | null {
		return this.pdfCopy.shown;
	}

	/** a file's bytes as they last arrived from the host, null when none did */
	cachedFile = (rel: string): Promise<Uint8Array | null> => this.fileCache.bytesOf(rel);

	/** what this window suggests is recorded: by itself in a shared project, by the host in a live session. A host from
	 *  before suggestions advertises no mode */
	get canSuggest(): boolean {
		return this.cloud || this.peers.some((p) => p.role === 'host' && p.suggesting !== undefined);
	}

	private suggesting = false;

	/** this guest's mode, which the host records its edits in */
	setSuggesting(on: boolean): void {
		this.suggesting = on;
		this.session?.setSuggesting(on);
	}

	private author = '';

	/** the name this guest signs comments with, which the host records its suggestions under */
	setAuthor(name: string): void {
		this.author = name;
		this.session?.setAuthor(name);
	}

	/** who made a change this guest received and in which mode, or null for its own; with no origin, the change being applied now */
	remoteAuthorOf(origin: unknown = this.session): ReturnType<CollabSession['authorOf']> | null {
		const from = this.session?.senderOf(origin) ?? null;
		return from === null ? null : this.session!.authorOf(from, this.cloud);
	}

	/** null until the host shares the file as text: a file this guest just made or renamed is not there yet */
	ytextFor(rel: string): Y.Text | null {
		const entry = this.doc ? manifestOf(this.doc).get(rel) : undefined;
		return entry && !entry.gone && entry.kind === 'text' ? textOf(this.doc!, rel) : null;
	}

	/** object URL for a file the host serves on demand (images); '' until it arrives. */
	fileUrl(rel: string): string {
		void this.imageRev; // reactive: re-run when the bytes land
		void this.rev; // and when the manifest moves, since that is what carries a new file rev
		// the manifest entry's rev is the host's revision for the bytes on its disk
		const rev = this.doc ? Number((manifestOf(this.doc).get(rel) as ManifestEntry | undefined)?.rev ?? 0) : 0;
		return this.fileCache.urlFor(rel, rev, this.session ? (name) => this.session?.requestBlob(name) : null);
	}

	/** the host's bytes of a file it shares, asked for and waited on; the picture cache never sees them */
	fetchFile(rel: string): Promise<Uint8Array> {
		const session = this.session;
		return session ? this.fileFetches.ask('f:' + rel, (name) => session.requestBlob(name)) : Promise.reject(new Error('offline'));
	}

	/** the session's doc, null when there is none */
	get sessionDoc(): Y.Doc | null {
		return this.doc;
	}

	/** send a new file to the host, which writes it to disk (drag-in / paste / upload). */
	uploadFile = (rel: string, bytes: Uint8Array): void => this.session?.sendUpload(rel, bytes);

	private askHost = (p: ControlPayload): boolean => {
		this.session?.sendControl(p);
		return !!this.session;
	};
	/** SyncTeX asks ride the control channel; see GuestSyncRequests */
	private syncRequests = new GuestSyncRequests(this.askHost, this.pdfCopy, () => this.files);
	syncInverse = (page: number, x: number, y: number) => this.syncRequests.inverse(page, x, y);
	syncForward = (file: string, line: number) => this.syncRequests.forward(file, line);

	/** a shared project's versions of a file, asked of its room */
	readonly versions = new GuestVersionRequests(this.link, this.askHost);

	/** the session as an LSP transport's back end: a guest's intellisense is the host's tinymist */
	lspPort = () => this.control.port();

	/** Typst src -> preview: the jump comes back over the preview channel routed to only this guest */
	requestTypstScroll = this.control.typstScroll;

	isLocked = (rel: string): boolean => this.files.find((f) => f.rel === rel)?.locked ?? false;

	requestCompile = this.control.compile;
	requestCompileStop = this.control.compileStop;

	leave(): void {
		// an ended session is torn down already; an effect teardown reads the status from before the end
		if (!this.session && this.status !== 'joining') return;
		this.teardown(true);
		this.status = 'idle';
		this.endedReason = '';
		this.changed();
	}

	refreshIdentity(): void {
		if (!this.session) return;
		const me = presenceIdentity('guest', this.doc?.clientID ?? 0);
		this.selfName = me.name;
		this.session.setIdentity(me);
	}

	/** back to a clean slate (from the goodbye screen). */
	reset(): void {
		this.teardown(true);
		this.status = 'idle';
		this.endedReason = '';
		this.joinError = '';
	}

	private teardown(destroySession: boolean): void {
		this.fileFetches.rejectAll();
		this.folderName = '';
		this.hashesOffered = false;
		this.cloud = false;
		this.link.reset();
		forgetJoinCode();
		this.clearJoinTimer();
		this.hostSeen = false;
		this.fileWatchers.clear();
		// revoke, don't just drop: these are object URLs, and a surviving entry would also let the
		// next session render a previous host's image for a path that happens to match
		this.fileCache.clear();
		this.ghostState.clear();
		const session = this.session;
		this.session = null;
		this.transport = null;
		this.doc = null;
		this.fork?.destroy();
		this.fork = null;
		this.files = [];
		this.peers = [];
		this.pdfCopy.clear();
		this.pdfName = '';
		this.hostOnline = true;
		this.compileIntel = null;
		this.parseContext = null;
		this.folderSnippets = null;
		this.folderCommands = {};
		this.projectRoom = null;
		this.typstPreviewOffered = false;
		this.hostMainFile = null;
		this.hostCompiling = false;
		this.previewPage = null;
		this.previewPageAsked = false;
		this.onPreviewFrame = null;
		this.onTypstJump = null;
		this.selfName = '';
		this.seenPdfRev = 0;
		this.compileIntelRaw = undefined;
		this.requestedPdfRev = 0;
		if (destroySession) session?.destroy();
	}
}

export const collabGuest = new GuestCollabController();
