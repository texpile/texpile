import { newHexCommentId } from '$lib/comments/commentIds';
import type { SuggestedChange } from './overleafSuggestions';

const OVERLEAF_ID = /^([0-9a-f]{24})(-.+)?$/;

/** a log id that names an Overleaf thread or change, or a thread revived from one */
export function isOverleafId(id: string): boolean {
	return OVERLEAF_ID.test(id);
}

function hashOf(text: string, seed: number): number {
	let h = seed;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	return h >>> 0;
}

/** the id Overleaf knows a log thread by: its own when it has the shape, else 24 digits made from it */
export function overleafThreadIdOf(logId: string): string {
	const own = OVERLEAF_ID.exec(logId);
	if (own) return own[1];
	return [0x811c9dc5, 0x2545f491, 0x9e3779b9].map((seed) => hashOf(logId, seed).toString(16).padStart(8, '0')).join('');
}

/** a new id for a log thread that Overleaf still has after it was deleted */
export function revivedThreadId(logId: string): string {
	return `${overleafThreadIdOf(logId)}-${newHexCommentId().slice(0, 6)}`;
}

/** how Overleaf's ids and the session log's ids name the same thread or message, as seen by the last read */
export class ReviewIds {
	/** comment threads on Overleaf, by log id */
	readonly comments = new Map<string, { threadId: string; docId: string }>();
	/** tracked changes shown as suggestions, by log id */
	readonly suggestions = new Map<string, Pick<SuggestedChange, 'changeIds'> & { docId: string }>();
	/** threads that left the log in this session; the same id is not opened again */
	readonly retired = new Set<string>();
	/** the log id a thread of Overleaf takes when it is shown again after it was deleted */
	readonly revived = new Map<string, string>();
	private readonly texOfMessage = new Map<string, string>();
	private readonly messageOfTex = new Map<string, { messageId: string; threadId: string }>();

	/** the Overleaf thread a log thread is */
	threadOf(texId: string): string | undefined {
		return this.comments.get(texId)?.threadId;
	}

	messageOf(texId: string): { messageId: string; threadId: string } | undefined {
		return this.messageOfTex.get(texId);
	}

	bindMessage(messageId: string, texId: string, threadId: string): void {
		this.texOfMessage.set(messageId, texId);
		this.messageOfTex.set(texId, { messageId, threadId });
	}

	/** a thread deleted by mistake: Overleaf still has it, so the log shows it again under a new id */
	reviveThread(texId: string): void {
		const comment = this.comments.get(texId);
		if (!comment) return;
		this.comments.delete(texId);
		this.retired.add(texId);
		this.revived.set(comment.threadId, revivedThreadId(texId));
		for (const [tex, message] of [...this.messageOfTex]) {
			if (message.threadId !== comment.threadId) continue;
			this.messageOfTex.delete(tex);
			this.texOfMessage.delete(message.messageId);
		}
	}

	retire(texId: string): void {
		this.retired.add(texId);
		this.comments.delete(texId);
		this.suggestions.delete(texId);
	}
}
