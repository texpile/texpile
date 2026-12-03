import type * as Y from 'yjs';
import { isSafeCommentEvent } from '$lib/collab/protocol';
import { EXTERNAL_LOG_ORIGIN } from '$lib/comments/logOrigins';
import { parseLog, type CommentEvent } from '$lib/comments/log';

const RELAYED = new Set<CommentEvent['t']>(['open', 'reply', 'resolve', 'delete', 'edit', 'delete-message']);

/** the event of a log line that Overleaf has to be told, or null */
export function relayedEventOf(line: unknown): CommentEvent | null {
	if (typeof line !== 'string') return null;
	const [event] = parseLog(line);
	return event && isSafeCommentEvent(event) && RELAYED.has(event.t) ? event : null;
}

/** log lines Overleaf has not been told yet, held while the connection is down */
export class UnsentReviewLines {
	private readonly set = new Set<string>();

	constructor(private readonly log: Y.Array<string>) {}

	has(line: string): boolean {
		return this.set.has(line);
	}

	add(line: string): void {
		this.set.add(line);
	}

	delete(line: string): void {
		this.set.delete(line);
	}

	lines(): string[] {
		return [...this.set];
	}

	/** what lines of the log's own people make before the review exists */
	watch(takes: (transaction: Y.Transaction) => boolean): () => void {
		const onLog = (event: Y.YArrayEvent<string>, transaction: Y.Transaction) => {
			if (transaction.origin === EXTERNAL_LOG_ORIGIN || !takes(transaction)) return;
			for (const part of event.changes.delta) {
				for (const line of (part.insert as string[] | undefined) ?? []) if (relayedEventOf(line)) this.add(line as string);
			}
		};
		this.log.observe(onLog);
		return () => this.log.unobserve(onLog);
	}
}
