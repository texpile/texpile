import type * as Y from 'yjs';
import { EXTERNAL_LOG_ORIGIN } from '$lib/comments/logOrigins';
import { foldLog, parseLog, type CommentEvent } from '$lib/comments/log';
import { relayedEventOf, UnsentReviewLines } from '../mirror/unsentReviewLines';
import type { OverleafJoinedProject } from '../native/overleafTypes';
import type { OverleafSocket } from '../ot/overleafSocket';
import { commentEvents } from './reconcileComments';
import { suggestionEvents } from './reconcileSuggestions';
import { fetchThreads, type OverleafThread } from './overleafReviewApi';
import { remoteComments, remoteSuggestions } from './remoteState';
import { ReviewIds } from './reviewIds';
import { ReviewNames } from './reviewNames';
import { ReviewOutbound } from './reviewOutbound';
import type { ReviewDocs } from './reviewTypes';

const THREAD_EVENTS = ['new-comment', 'edit-message', 'delete-message', 'resolve-thread', 'reopen-thread', 'delete-thread'];

export type OverleafReviewOptions = {
	/** whether a change to the log is something to tell Overleaf: a guest's, or the folder's own */
	takes: (transaction: Y.Transaction) => boolean;
	/** kept beside the log, so lines not yet sent survive a restart */
	unsent?: UnsentReviewLines;
	/** the server keeps no comments or tracked changes (Community Edition) */
	onNoReview?: () => void;
};

/** a guest's change reached the host's doc from outside */
export function takesRemoteLines(transaction: Y.Transaction): boolean {
	return !transaction.local;
}

// Overleaf's comments and tracked changes as threads of the comment log, and what its writers do to them
export class OverleafReview {
	private readonly ids = new ReviewIds();
	private readonly names: ReviewNames;
	private readonly outbound: ReviewOutbound;
	private readonly accepted = new Set<string>();
	// lines of guests that Overleaf has not been told yet
	private readonly unsent: UnsentReviewLines;
	private readonly queued = new Set<string>();
	// what could not go out because Overleaf was unreachable, in order; it goes out again after the reconnect
	private held: { line: string; event: CommentEvent }[] = [];
	private told = false;
	private threads: Record<string, OverleafThread> = {};
	private stale = true;
	private listed = true;
	private reviewless = false;
	private chain: Promise<void> = Promise.resolve();
	private timer: ReturnType<typeof setTimeout> | null = null;
	private stopped = false;

	constructor(
		private readonly projectId: string,
		private readonly log: Y.Array<string>,
		private readonly docs: ReviewDocs,
		project: OverleafJoinedProject,
		private readonly onError: (code: string) => void,
		private readonly options: OverleafReviewOptions
	) {
		this.unsent = options.unsent ?? new UnsentReviewLines(log);
		this.names = new ReviewNames(projectId, project);
		this.outbound = new ReviewOutbound(projectId, this.ids, docs, this.accepted);
		this.log.observe(this.onLog);
	}

	/** reads Overleaf's comments into the log once */
	async start(): Promise<void> {
		this.refetch();
		if (this.stopped) return;
		for (const line of this.unsent.lines()) if (!this.queued.has(line)) this.requeue(line);
		return this.queue(() => this.reconcile());
	}

	stop(): void {
		this.stopped = true;
		if (this.timer) clearTimeout(this.timer);
		this.log.unobserve(this.onLog);
	}

	/** comments or tracked changes moved */
	rangesChanged(): void {
		this.schedule(RANGES_DELAY_MS);
	}

	/** after a reconnect what waited goes out and the threads are read again */
	resync(): void {
		this.flushHeld();
		this.refetch();
		this.schedule(0);
	}

	private flushHeld(): void {
		const held = this.held;
		this.held = [];
		for (const { line, event } of held) void this.queue(() => this.deliver(line, event));
	}

	listen(socket: OverleafSocket): (() => void)[] {
		return [
			...THREAD_EVENTS.map((name) =>
				socket.on(name, (...args) => {
					if (name === 'delete-thread') for (const doc of this.docs.all()) this.docs.dropComment(doc.id, String(args[0]));
					this.refetch();
					this.schedule(EVENT_DELAY_MS);
				})
			),
			socket.on('accept-changes', (docId, changeIds) => {
				for (const id of Array.isArray(changeIds) ? changeIds : []) this.accepted.add(String(id));
				this.docs.refreshRanges(String(docId));
			})
		];
	}

	private refetch(): void {
		this.stale = true;
	}

	private schedule(delayMs: number): void {
		if (this.stopped || this.timer) return;
		this.timer = setTimeout(() => {
			this.timer = null;
			void this.queue(() => this.reconcile());
		}, delayMs);
	}

	private queue(task: () => Promise<void>): Promise<void> {
		this.chain = this.chain.then(task).catch((error) => this.onError(error instanceof Error ? error.message : 'server'));
		return this.chain;
	}

	private readonly onLog = (event: Y.YArrayEvent<string>, transaction: Y.Transaction): void => {
		if (transaction.origin === EXTERNAL_LOG_ORIGIN || !this.options.takes(transaction)) return;
		for (const part of event.changes.delta) {
			for (const line of (part.insert as string[] | undefined) ?? []) this.take(line);
		}
	};

	// a line kept from before the app was closed
	private requeue(line: string): void {
		const event = relayedEventOf(line);
		if (!event || (event.t === 'open' && !this.docs.hasDoc(event.file))) return this.unsent.delete(line);
		this.queued.add(line);
		void this.queue(() => this.deliver(line, event));
	}

	private take(line: unknown): void {
		const event = relayedEventOf(line);
		if (!event || typeof line !== 'string') return;
		if (event.t === 'open' && !this.docs.hasDoc(event.file)) return;
		this.queued.add(line);
		this.unsent.add(line);
		if (event.t === 'resolve' && event.decision === 'rejected') {
			const thread = foldLog(parseLog(this.log.toArray().join('\n'))).find((t) => t.id === event.thread);
			this.outbound.arrived(event, thread?.restore ?? '');
		}
		void this.queue(() => this.deliver(line, event));
	}

	private async deliver(line: string, event: CommentEvent): Promise<void> {
		try {
			await this.outbound.send(event);
			this.unsent.delete(line);
			this.queued.delete(line);
			this.told = false;
		} catch (error) {
			const code = error instanceof Error ? error.message : 'server';
			if (code === 'network') this.held.push({ line, event });
			else {
				const live = foldLog(this.sent());
				this.unsent.delete(line);
				this.queued.delete(line);
				this.write(this.outbound.failed(event, live, new Date().toISOString()));
			}
			if (!this.told) this.onError(code);
			this.told = true;
		} finally {
			this.refetch();
			this.schedule(EVENT_DELAY_MS);
		}
	}

	private async reconcile(): Promise<void> {
		if (this.stopped || this.reviewless) return;
		if (this.stale) {
			this.stale = false;
			// a read-only link is refused the comment threads and sees the text alone
			this.listed = true;
			this.threads = await fetchThreads(this.projectId).catch((error) => {
				if (error instanceof Error && error.message === 'forbidden') {
					this.listed = false;
					return {};
				}
				// a joined project with no threads route is a server without review
				if (error instanceof Error && error.message === 'not-found') {
					this.reviewless = true;
					this.options.onNoReview?.();
					return {};
				}
				this.stale = true;
				throw error;
			});
			// Overleaf answers, so what waited for a joined doc or a connection goes out now
			this.flushHeld();
		}
		// ranges such a server still holds have no way to be accepted
		if (this.reviewless) return;
		const docs = this.docs.all();
		const remoteChanges = await remoteSuggestions(docs, this.names);
		if (this.stopped) return;
		function text(docId: string): string {
			return docs.find((doc) => doc.id === docId)?.text ?? '';
		}
		const lines = this.sent();
		const log = foldLog(lines);
		const opened = new Set(lines.flatMap((event) => (event.t === 'open' ? [event.id] : [])));
		const at = new Date().toISOString();
		const liveFiles = new Set(docs.map((doc) => doc.path));
		const events = [
			...commentEvents(remoteComments(this.threads, docs, this.names), log, opened, this.ids, text, at, { liveFiles, listed: this.listed }),
			...suggestionEvents(remoteChanges, log, this.ids, text, this.accepted, at, {
				opened,
				docOfFile: (file) => docs.find((doc) => doc.path === file)?.id
			})
		];
		this.write(events);
	}

	private sent(): CommentEvent[] {
		return parseLog(
			this.log
				.toArray()
				.filter((line) => typeof line === 'string' && !this.unsent.has(line))
				.join('\n')
		);
	}

	private write(events: CommentEvent[]): void {
		if (!events.length) return;
		const lines = events.map((event) => JSON.stringify(event));
		this.log.doc!.transact(() => this.log.push(lines), EXTERNAL_LOG_ORIGIN);
	}
}

const RANGES_DELAY_MS = 400;
const EVENT_DELAY_MS = 150;
