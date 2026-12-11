import type * as Y from 'yjs';
import { applyOtOp, changesText, type OtOp } from './otOp';
import { changesSpan, insideSpan, type TextSpan } from './changeSpan';
import { OtDocState, type OtTracking, type ReceivedUpdate } from './otDocState';
import { decodeOverleafRanges, shiftRanges, type OverleafRanges } from './overleafRanges';
import { readJoinDocReply, type JoinDocReply, type OverleafSocket, type OverleafUpdate, type OverleafUpdateMeta } from './overleafSocket';
import { besideOwnChange, trackRanges, TrackSeed } from './trackedRanges';
import { decodeOverleafLines, OVERLEAF_MAX_DOC_LENGTH, storableText, type OverleafRewriteKind } from './overleafText';
import { reconcileTexts } from './reconcileTexts';
import { applyEdits, applyEditsToText, editsBetween, type MergeEdit } from '$lib/mirror/textEdits';
import { applyOtOpToText, deltaToOtOp, rewriteUnstorable } from './yTextOps';

/** offline: the connection or the server failed; edits keep gathering until `rejoin` */
export type OverleafDocLinkState = 'idle' | 'joining' | 'live' | 'offline' | 'closed';

export class OverleafLinkError extends Error {}
/** the text is past Overleaf's size limit; edits wait until it is smaller again */
export class OverleafDocTooLargeError extends OverleafLinkError {}

export type OverleafDocLinkOptions = {
	ytext: Y.Text;
	docId: string;
	socket: OverleafSocket;
	/** the transaction origin of every change the link makes to the text */
	origin: unknown;
	/** the origin of the text the join seeds; `origin` when left out */
	seedOrigin?: unknown;
	/** changes the link neither sends nor takes back, besides its own */
	ignoreOrigins?: unknown[];
	/** how long local edits gather before they go out as one update */
	flushDelayMs?: number;
	/** a local edit held text Overleaf stores differently, and the text was changed to match */
	onRewrite?: (kinds: OverleafRewriteKind[]) => void;
	/** local text that lost to the server's in a merge, or that sat in the text before the first join */
	onConflict?: (localText: string) => void;
	onError?: (error: Error) => void;
	onState?: (state: OverleafDocLinkState) => void;
	/** whether edits go out as tracked changes */
	tracked?: () => boolean;
	/** the account's Overleaf user id, the author of its tracked changes */
	userId?: string;
	/** the comments or tracked changes moved, appeared or went */
	onRanges?: () => void;
	/** the last text the server and this text agreed on before this link; the first join merges three ways from it */
	base?: string;
	/** every local edit is acknowledged; `text` is the server's */
	onSynced?: (text: string) => void;
	/** local edits are taken back instead of sent */
	readOnly?: () => boolean;
};

const TEXT_OT_TYPE = 'sharejs-text-ot';
const RANGES_REFRESH_MS = 250;
const UNTRACKED_WINDOW_MS = 5000;

const SUGGEST_ORIGIN = Symbol('overleaf-suggest');

/** keeps one Overleaf doc and one Y.Text equal, both ways */
export class OverleafDocLink {
	/** comments and tracked changes, positioned in the Y.Text */
	ranges: OverleafRanges = { changes: [], comments: [] };

	private socket: OverleafSocket;
	private ot: OtDocState | null = null;
	// the Y.Text as the link last saw it, for the text of a delete
	private localText = '';
	private phase: OverleafDocLinkState = 'idle';
	// what arrives while a joinDoc is out; the catch-up decides which of it still applies
	private held: OverleafUpdate[] | null = null;
	private detachSocket: (() => void)[] = [];
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private openSeq = 0;
	// otUpdateErrors seen with the same op in flight; the second time the difference goes out in its place
	private inflightErrors = 0;
	private mustReconcile = false;
	// after an otUpdateError the last update received may be one the server sent out and then dropped
	private checkLastUpdate = false;
	private reportedTooLarge = false;
	private inflightTracked = false;
	private untrackedNext: ({ until: number; insert: string } & TextSpan) | null = null;
	private rangesTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly options: OverleafDocLinkOptions) {
		this.socket = options.socket;
		options.ytext.observe(this.onTextChange);
	}

	get state(): OverleafDocLinkState {
		return this.phase;
	}

	get version(): number | null {
		return this.ot?.version ?? null;
	}

	/** the server's text at `version`, as far as the link knows */
	get serverText(): string | null {
		return this.ot?.serverText ?? null;
	}

	/** joined, and every local edit acknowledged */
	get synced(): boolean {
		return this.phase === 'live' && (this.ot?.synced ?? false);
	}

	/** nothing of its own waits to be sent, or the link is not live to send it */
	get settled(): boolean {
		return this.phase !== 'live' || (this.ot?.synced ?? true);
	}

	join(): Promise<void> {
		return this.open(this.socket);
	}

	/** after a reconnect: catches up from the last version and resends what was not acknowledged */
	rejoin(socket: OverleafSocket): Promise<void> {
		return this.open(socket);
	}

	destroy(): void {
		if (this.phase === 'closed') return;
		this.options.ytext.unobserve(this.onTextChange);
		this.clearFlush();
		if (this.rangesTimer) clearTimeout(this.rangesTimer);
		for (const off of this.detachSocket) off();
		this.held = null;
		this.setPhase('closed');
		this.socket.emit('leaveDoc', [this.options.docId]).catch(() => {});
	}

	private async open(socket: OverleafSocket): Promise<void> {
		if (this.phase === 'closed') throw new OverleafLinkError('The link to Overleaf is closed.');
		const seq = ++this.openSeq;
		this.attach(socket);
		this.clearFlush();
		this.held = [];
		this.setPhase('joining');
		try {
			const ot = this.ot;
			const from = ot && this.checkLastUpdate ? (ot.lastRemoteVersion ?? ot.version) : ot?.version;
			let reply = ot && !this.mustReconcile ? await this.joinDoc(from!).catch(() => null) : null;
			if (!this.stillOpening(seq)) return;
			if (!reply || !this.catchUp(reply, from !== ot?.version)) {
				reply ??= await this.joinDoc(-1);
				if (!this.stillOpening(seq)) return;
				if (this.ot) this.reconcile(reply);
				else this.seed(reply);
			}
		} catch (error) {
			if (seq !== this.openSeq || this.state === 'closed') return;
			this.held = null;
			this.setPhase('offline');
			throw error;
		}
		this.mustReconcile = false;
		this.checkLastUpdate = false;
		const held = this.held ?? [];
		this.held = null;
		this.setPhase('live');
		for (const update of held) if (!this.take(update)) return;
		this.send();
		this.reportSynced();
	}

	private reportSynced(): void {
		if (this.synced) this.options.onSynced?.(this.ot!.serverText);
	}

	private stillOpening(seq: number): boolean {
		if (seq !== this.openSeq) return false;
		if (this.phase !== 'joining') throw new OverleafLinkError('The connection to Overleaf closed while joining.');
		return true;
	}

	private async joinDoc(fromVersion: number): Promise<JoinDocReply> {
		const args = await this.socket.emit('joinDoc', [this.options.docId, fromVersion, { encodeRanges: true }]);
		const reply = readJoinDocReply(args);
		if (reply.type !== TEXT_OT_TYPE) throw new OverleafLinkError(`Texpile cannot edit a ${reply.type} document live.`);
		return reply;
	}

	private seed(reply: JoinDocReply): void {
		const base = this.options.base;
		const readOnly = this.options.readOnly?.() ?? false;
		if (base !== undefined && !readOnly) {
			this.ot = new OtDocState(base, reply.version);
			return this.reconcile(reply);
		}
		const server = decodeOverleafLines(reply.lines);
		const local = this.options.ytext.toString();
		if (local && local !== server && !readOnly) this.options.onConflict?.(local);
		this.writeText(editsBetween(local, server), this.options.seedOrigin ?? this.options.origin);
		this.ot = new OtDocState(server, reply.version);
		this.ranges = decodeOverleafRanges(reply.ranges);
		this.options.onRanges?.();
	}

	private catchUp(reply: JoinDocReply, checkLast: boolean): boolean {
		const ot = this.ot!;
		if (checkLast && !ot.keptLast(reply.ops[0])) {
			const undo = ot.dropLast();
			if (!undo) return false;
			this.applyRemote(undo);
		}
		for (const update of reply.ops) {
			const kind = this.receive(update);
			if (kind === 'gap' || kind === 'failed') return false;
		}
		if (ot.version !== reply.version || ot.serverText !== decodeOverleafLines(reply.lines)) return false;
		if (ot.inflight && (this.inflightErrors >= 2 || !ot.inflightApplies())) return false;
		this.ranges = this.localRanges(reply);
		this.options.onRanges?.();
		return true;
	}

	// the server moved on without the link: three-way merge from the last text both agreed on
	private reconcile(reply: JoinDocReply): void {
		const server = decodeOverleafLines(reply.lines);
		const local = this.storableLocalText();
		const result = reconcileTexts(this.ot!.serverText, local, server);
		if (result.conflict) this.options.onConflict?.(local);
		this.writeText(result.localEdits, this.options.origin);
		this.ot = new OtDocState(server, reply.version);
		this.ot.submit(result.serverOp);
		this.inflightErrors = 0;
		this.ranges = this.localRanges(reply);
		this.options.onRanges?.();
	}

	private storableLocalText(): string {
		const local = this.options.ytext.toString();
		const storable = storableText(local);
		this.writeText(storable === local ? [] : editsBetween(local, storable), this.options.origin);
		return storable;
	}

	private writeText(edits: MergeEdit[], origin: unknown): void {
		const ytext = this.options.ytext;
		this.localText = applyEdits(ytext.toString(), edits);
		if (edits.length) ytext.doc!.transact(() => applyEditsToText(ytext, edits), origin);
	}

	// ranges arrive in server positions; the local text also holds what is in flight and pending
	private localRanges(reply: JoinDocReply): OverleafRanges {
		const ot = this.ot!;
		const sent = this.rangesAfter(
			decodeOverleafRanges(reply.ranges),
			ot.inflight ?? [],
			ot.inflightTracking,
			new TrackSeed(ot.inflightSeed)
		);
		return ot.segments.reduce((all, s) => this.rangesAfter(all, s.op, s.tracking, new TrackSeed(s.ids.seed)), sent);
	}

	private tracks(op: OtOp, tracking: OtTracking): boolean {
		return changesText(op) && (tracking === 'tracked' || (tracking === 'auto' && (this.options.tracked?.() ?? false)));
	}

	// a tracked edit shows as a suggestion at once, as the server will record it
	private rangesAfter(ranges: OverleafRanges, op: OtOp, tracking: OtTracking, ids: TrackSeed | null): OverleafRanges {
		if (!ids || !this.tracks(op, tracking)) return shiftRanges(ranges, op);
		return trackRanges(ranges, op, this.options.userId ?? '', ids);
	}

	private attach(socket: OverleafSocket): void {
		for (const off of this.detachSocket) off();
		this.socket = socket;
		this.detachSocket = [
			socket.on('otUpdateApplied', (update) => this.onUpdate(socket, update as OverleafUpdate)),
			socket.on('otUpdateError', (message, detail) => this.onUpdateError(socket, message, detail)),
			socket.on('disconnect', () => {
				if (socket === this.socket) this.fail(new OverleafLinkError('The connection to Overleaf closed.'));
			})
		];
	}

	private onUpdate(socket: OverleafSocket, update: OverleafUpdate): void {
		if (socket !== this.socket || update?.doc !== this.options.docId) return;
		if (this.held) this.held.push(update);
		else if (this.phase === 'live') this.take(update);
	}

	private onUpdateError(socket: OverleafSocket, message: unknown, detail: unknown): void {
		if (socket !== this.socket) return;
		const docId = (detail as { doc_id?: string } | undefined)?.doc_id;
		// the server drops the whole connection; another doc's error reaches this link as the disconnect
		if (docId && docId !== this.options.docId) return;
		if (this.ot?.inflight) this.inflightErrors++;
		this.checkLastUpdate = true;
		this.fail(new OverleafLinkError(typeof message === 'string' ? message : 'Overleaf refused an update.'));
	}

	/** false when the link stopped reading to catch up or failed */
	private take(update: OverleafUpdate): boolean {
		const kind = this.receive(update);
		if (kind === 'gap') this.open(this.socket).catch((error) => this.fail(error));
		return kind !== 'gap' && kind !== 'failed';
	}

	private receive(update: OverleafUpdate): ReceivedUpdate['kind'] | 'failed' {
		const ot = this.ot!;
		try {
			const received = ot.receive(update);
			if (received.kind === 'remote') {
				this.applyRemote(received.op, update.meta);
				if (update.meta?.tc) this.refreshRangesSoon();
			}
			if (received.kind === 'acked') {
				this.inflightErrors = 0;
				if (this.inflightTracked) this.refreshRangesSoon();
				this.inflightTracked = false;
				this.scheduleFlush();
			}
			if (received.kind === 'acked' || received.kind === 'remote') this.reportSynced();
			return received.kind;
		} catch (error) {
			this.mustReconcile = true;
			this.fail(error);
			return 'failed';
		}
	}

	private applyRemote(op: OtOp, meta?: OverleafUpdateMeta): void {
		this.localText = applyOtOp(this.localText, op);
		const ids = meta?.tc ? new TrackSeed(meta.tc) : null;
		this.ranges = ids ? trackRanges(this.ranges, op, meta?.user_id ?? '', ids) : shiftRanges(this.ranges, op);
		this.options.onRanges?.();
		if (!changesText(op)) return;
		const ytext = this.options.ytext;
		ytext.doc!.transact(() => applyOtOpToText(ytext, op), this.options.origin);
	}

	private readonly onTextChange = (event: Y.YTextEvent, transaction: Y.Transaction): void => {
		const { origin, seedOrigin, ignoreOrigins } = this.options;
		if (transaction.origin === origin || (seedOrigin !== undefined && transaction.origin === seedOrigin)) return;
		if (ignoreOrigins?.includes(transaction.origin)) return;
		const ot = this.ot;
		if (!ot || this.phase === 'closed') return;
		if (this.options.readOnly?.()) {
			queueMicrotask(() => this.takeBack());
			return;
		}
		let op: OtOp;
		try {
			op = deltaToOtOp(event.delta, this.localText);
		} catch (error) {
			this.mustReconcile = true;
			this.fail(error);
			return;
		}
		const rewrite = rewriteUnstorable(this.options.ytext, op, origin);
		const tracking = transaction.origin === SUGGEST_ORIGIN ? 'tracked' : this.takesUntracked(rewrite.op) ? 'untracked' : 'auto';
		const sent = this.tracks(rewrite.op, tracking)
			? besideOwnChange(rewrite.op, this.localText, this.ranges, this.options.userId ?? '')
			: rewrite.op;
		this.localText = applyOtOp(this.localText, sent);
		this.ranges = this.rangesAfter(this.ranges, sent, tracking, ot.submit(sent, tracking));
		this.options.onRanges?.();
		if (rewrite.kinds.length) this.options.onRewrite?.(rewrite.kinds);
		this.scheduleFlush();
	};

	private takeBack(): void {
		if (this.phase === 'closed') return;
		const ytext = this.options.ytext;
		const edits = editsBetween(ytext.toString(), this.localText);
		if (edits.length) ytext.doc!.transact(() => applyEditsToText(ytext, edits), this.options.origin);
	}

	/** anchors comment thread `threadId` on the text between `from` and `to` */
	addComment(from: number, to: number, threadId: string): void {
		const ot = this.ot;
		if (!ot || this.phase === 'closed') return;
		const op: OtOp = [{ p: from, c: this.localText.slice(from, to), t: threadId }];
		ot.submit(op);
		this.ranges = shiftRanges(this.ranges, op);
		this.options.onRanges?.();
		this.scheduleFlush();
	}

	dropComment(threadId: string): void {
		this.ranges = { ...this.ranges, comments: this.ranges.comments.filter((comment) => comment.id !== threadId) };
		this.options.onRanges?.();
	}

	/** replaces `from`..`to` with `insert` as a tracked change, whatever the project tracks; false when the text moved on */
	suggestEdit(from: number, to: number, insert: string): boolean {
		const ytext = this.options.ytext;
		if (this.phase === 'closed' || to > ytext.length) return false;
		ytext.doc!.transact(() => {
			if (to > from) ytext.delete(from, to - from);
			if (insert) ytext.insert(from, insert);
		}, SUGGEST_ORIGIN);
		return true;
	}

	/** the next edit that puts `insert` back, or stays inside the changes `changeIds`, goes out untracked: a Reject's words, which
	 *  the editor may write as a smaller edit ("stop" back to "start" as op to art) */
	sendUntracked(insert: string, changeIds: readonly string[] = []): void {
		this.untrackedNext = { until: Date.now() + UNTRACKED_WINDOW_MS, insert, ...changesSpan(this.ranges, changeIds) };
	}

	private takesUntracked(op: OtOp): boolean {
		const wanted = this.untrackedNext;
		if (!wanted) return false;
		if (Date.now() > wanted.until) {
			this.untrackedNext = null;
			return false;
		}
		const inserted = op.map((component) => ('i' in component ? component.i : '')).join('');
		if (!changesText(op) || (inserted !== wanted.insert && !insideSpan(op, wanted.from, wanted.to + inserted.length))) return false;
		this.untrackedNext = null;
		return true;
	}

	/** reads the ranges again; the server makes tracked changes and accepts them out of sight of the ops */
	refreshRangesSoon(): void {
		if (this.rangesTimer) clearTimeout(this.rangesTimer);
		this.rangesTimer = setTimeout(() => {
			this.rangesTimer = null;
			void this.refreshRanges();
		}, RANGES_REFRESH_MS);
	}

	private async refreshRanges(): Promise<void> {
		const ot = this.ot;
		if (!ot || this.phase !== 'live') return;
		const version = ot.version;
		const reply = await this.joinDoc(version).catch(() => null);
		if (this.ot !== ot || this.phase !== 'live' || !reply) return;
		if (reply.version !== ot.version || reply.version !== version) return this.refreshRangesSoon();
		this.ranges = this.localRanges(reply);
		this.options.onRanges?.();
	}

	private scheduleFlush(): void {
		if (this.flushTimer !== null || this.phase !== 'live') return;
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			this.send();
		}, this.options.flushDelayMs ?? 150);
	}

	private clearFlush(): void {
		if (this.flushTimer !== null) clearTimeout(this.flushTimer);
		this.flushTimer = null;
	}

	private send(): void {
		const ot = this.ot;
		if (this.phase !== 'live' || !ot) return;
		// the server refuses a doc past the limit by dropping every editor of it
		if (this.localText.length > OVERLEAF_MAX_DOC_LENGTH) {
			if (!this.reportedTooLarge) this.options.onError?.(new OverleafDocTooLargeError('The document is too large for Overleaf.'));
			this.reportedTooLarge = true;
			return;
		}
		this.reportedTooLarge = false;
		const update = ot.nextUpdate(this.options.docId, this.socket.publicId);
		if (!update) return;
		this.inflightTracked = this.tracks(update.op, ot.inflightTracking);
		if (this.inflightTracked) update.meta = { tc: ot.inflightSeed };
		const socket = this.socket;
		socket.emit('applyOtUpdate', [this.options.docId, update]).catch((error) => {
			if (socket === this.socket) this.fail(error);
		});
	}

	private fail(error: unknown): void {
		if (this.phase === 'closed' || this.phase === 'offline') return;
		this.clearFlush();
		this.held = null;
		this.setPhase('offline');
		this.options.onError?.(error instanceof Error ? error : new OverleafLinkError(String(error)));
	}

	private setPhase(phase: OverleafDocLinkState): void {
		if (phase === this.phase) return;
		this.phase = phase;
		this.options.onState?.(phase);
	}
}
