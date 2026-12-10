import { resolveAnchor } from '$lib/comments/anchorSearch';
import { deleteEvent, resolveEvent, type CommentEvent, type CommentThread } from '$lib/comments/log';
import { acceptChanges, deleteMessage, fetchThreads, deleteThread, editMessage, postMessage, setThreadResolved } from './overleafReviewApi';
import { overleafThreadIdOf, type ReviewIds } from './reviewIds';
import type { ReviewDocs } from './reviewTypes';

// what a guest did to comments and suggestions, done on Overleaf
export class ReviewOutbound {
	constructor(
		private readonly projectId: string,
		private readonly ids: ReviewIds,
		private readonly docs: ReviewDocs,
		private readonly accepted: Set<string>
	) {}

	/** at the moment the guest's line arrives: a Reject's words follow at once and must not be tracked */
	arrived(event: CommentEvent, restore: string): void {
		if (event.t !== 'resolve' || event.decision !== 'rejected') return;
		const suggestion = this.ids.suggestions.get(event.thread);
		if (suggestion) this.docs.sendUntracked(suggestion.docId, restore, suggestion.changeIds);
	}

	/** what puts the log back in line with Overleaf after `event` could not be done there; `live` is the log without it */
	failed(event: CommentEvent, live: CommentThread[], at: string): CommentEvent[] {
		if (event.t === 'open') {
			this.ids.retire(event.id);
			return [deleteEvent({ thread: event.id, by: '', at })];
		}
		if (event.t === 'delete') this.ids.reviveThread(event.thread);
		if (event.t === 'delete-message') {
			const thread = live.find((t) => t.messages.some((m) => m.id === event.message));
			if (!thread) return [];
			this.ids.reviveThread(thread.id);
			return [deleteEvent({ thread: thread.id, by: '', at })];
		}
		if (event.t === 'resolve' && this.ids.suggestions.has(event.thread)) {
			for (const id of this.ids.suggestions.get(event.thread)!.changeIds) this.accepted.delete(id);
			return [resolveEvent({ thread: event.thread, resolved: false, by: '', at })];
		}
		return [];
	}

	async send(event: CommentEvent): Promise<void> {
		if (event.t === 'open') return this.open(event);
		if (event.t === 'reply') return this.reply(event.thread, event.id, event.body);
		if (event.t === 'resolve') return this.resolve(event.thread, event.resolved, event.decision);
		if (event.t === 'delete') return this.delete(event.thread);
		const message = event.t === 'edit' || event.t === 'delete-message' ? this.ids.messageOf(event.message) : undefined;
		if (!message) return;
		if (event.t === 'edit') return editMessage(this.projectId, message.threadId, message.messageId, event.body);
		if (event.t !== 'delete-message') return;
		const left = (await fetchThreads(this.projectId))[message.threadId]?.messages?.length ?? 0;
		if (left > 1) await deleteMessage(this.projectId, message.threadId, message.messageId);
		else await this.delete(this.threadOfMessage(event.message, message.threadId));
	}

	private async open(event: Extract<CommentEvent, { t: 'open' }>): Promise<void> {
		if (event.restore !== undefined) return;
		const doc = this.docs.byPath(event.file);
		if (!doc && this.docs.hasDoc(event.file)) throw new Error('network');
		const at = doc && resolveAnchor(doc.text, event.anchor);
		if (!doc || !at || at.to <= at.from) throw new Error('not-found');
		const threadId = this.ids.threadOf(event.id) ?? overleafThreadIdOf(event.id);
		this.ids.comments.set(event.id, { threadId, docId: doc.id });
		await this.reply(event.id, event.id, event.body);
		this.docs.addComment(doc.id, at.from, at.to, threadId);
	}

	private async reply(thread: string, texId: string, body: string): Promise<void> {
		const threadId = this.ids.threadOf(thread);
		if (!threadId) return;
		const id = await postMessage(this.projectId, threadId, body);
		if (id) this.ids.bindMessage(id, texId, threadId);
	}

	private async resolve(thread: string, resolved: boolean, decision: string | undefined): Promise<void> {
		const suggestion = this.ids.suggestions.get(thread);
		if (suggestion) {
			if (!resolved || (decision !== 'accepted' && decision !== 'rejected')) return;
			for (const id of suggestion.changeIds) this.accepted.add(id);
			await acceptChanges(this.projectId, suggestion.docId, suggestion.changeIds);
			this.docs.refreshRanges(suggestion.docId);
			return;
		}
		const comment = this.ids.comments.get(thread);
		if (comment) await setThreadResolved(this.projectId, comment.docId, comment.threadId, resolved);
	}

	// a thread without messages is gone, so its range goes with it
	private threadOfMessage(texMessage: string, threadId: string): string {
		return [...this.ids.comments].find(([, comment]) => comment.threadId === threadId)?.[0] ?? texMessage;
	}

	private async delete(thread: string): Promise<void> {
		const comment = this.ids.comments.get(thread);
		if (!comment) return;
		await deleteThread(this.projectId, comment.docId, comment.threadId);
		this.ids.retire(thread);
	}
}
