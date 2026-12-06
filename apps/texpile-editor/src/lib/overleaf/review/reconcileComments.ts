import { buildAnchor, resolveExactly } from '$lib/comments/anchorSearch';
import {
	anchorEvent,
	deleteEvent,
	deleteMessageEvent,
	editEvent,
	openEvent,
	replyEvent,
	resolveEvent,
	type CommentEvent,
	type CommentThread
} from '$lib/comments/log';
import { isSuggestion } from '$lib/comments/suggest';
import { isOverleafId, overleafThreadIdOf, type ReviewIds } from './reviewIds';
import type { RemoteComment } from './reviewTypes';

/** which log message each message of Overleaf is: by id, then by words, and the first by its place */
function pairMessages(remote: RemoteComment, thread: CommentThread): Map<string, string> {
	const pairs = new Map<string, string>();
	const claimed = new Set<string>();
	function pair(remoteId: string, texId: string): void {
		pairs.set(remoteId, texId);
		claimed.add(texId);
	}
	for (const message of remote.messages) if (thread.messages.some((m) => m.id === message.id)) pair(message.id, message.id);
	for (const message of remote.messages) {
		if (pairs.has(message.id)) continue;
		const same = thread.messages.find((m) => !claimed.has(m.id) && m.body === message.content);
		if (same) pair(message.id, same.id);
	}
	const [first] = remote.messages;
	if (first && !pairs.has(first.id) && thread.messages[0] && !claimed.has(thread.messages[0].id)) pair(first.id, thread.messages[0].id);
	return pairs;
}

function messageEvents(remote: RemoteComment, thread: CommentThread, ids: ReviewIds, at: string): CommentEvent[] {
	const events: CommentEvent[] = [];
	const pairs = pairMessages(remote, thread);
	for (const message of remote.messages) {
		const texId = pairs.get(message.id);
		if (!texId) {
			pairs.set(message.id, message.id);
			events.push(replyEvent({ id: message.id, thread: thread.id, by: message.by, body: message.content, at: message.at }));
		} else if (thread.messages.find((m) => m.id === texId)?.body !== message.content) {
			events.push(editEvent({ message: texId, body: message.content, by: message.by, at }));
		}
		ids.bindMessage(message.id, pairs.get(message.id)!, remote.id);
	}
	const paired = new Set(pairs.values());
	for (const message of thread.messages) if (!paired.has(message.id)) events.push(deleteMessageEvent({ message: message.id, by: '', at }));
	return events;
}

function anchorEvents(remote: RemoteComment, thread: CommentThread, text: string, at: string): CommentEvent[] {
	const wanted = buildAnchor(text, remote.from, remote.to);
	const found = resolveExactly(text, thread.anchor);
	const moved = !found || found.from !== remote.from || found.to !== remote.to;
	if (thread.file === remote.path && !moved) return [];
	return [anchorEvent({ thread: thread.id, anchor: wanted, file: thread.file === remote.path ? undefined : remote.path, by: '', at })];
}

function openEvents(remote: RemoteComment, texId: string, text: string, ids: ReviewIds, at: string): CommentEvent[] {
	const [first, ...rest] = remote.messages;
	ids.bindMessage(first.id, texId, remote.id);
	const events: CommentEvent[] = [
		openEvent({
			id: texId,
			file: remote.path,
			by: first.by,
			body: first.content,
			anchor: buildAnchor(text, remote.from, remote.to),
			at: first.at
		})
	];
	for (const message of rest) {
		ids.bindMessage(message.id, message.id, remote.id);
		events.push(replyEvent({ id: message.id, thread: texId, by: message.by, body: message.content, at: message.at }));
	}
	if (remote.resolved) events.push(resolveEvent({ thread: texId, resolved: true, by: remote.resolvedBy, at }));
	return events;
}

export type CommentScope = {
	/** the files whose doc is joined, so a thread missing from Overleaf there is gone from it */
	liveFiles: ReadonlySet<string>;
	/** false when Overleaf refused the threads, so none is known to be gone */
	listed: boolean;
};

/** what the log needs to say what Overleaf's comment threads say */
export function commentEvents(
	remote: RemoteComment[],
	log: CommentThread[],
	opened: ReadonlySet<string>,
	ids: ReviewIds,
	textOf: (docId: string) => string,
	at: string,
	scope: CommentScope
): CommentEvent[] {
	const events: CommentEvent[] = [];
	const threads = new Map(log.map((t) => [t.id, t]));
	const byOverleafId = new Map<string, string>();
	for (const thread of log) if (!isSuggestion(thread)) byOverleafId.set(overleafThreadIdOf(thread.id), thread.id);
	const present = new Set<string>();
	for (const comment of remote) {
		if (!comment.messages.length) continue;
		const texId = threads.has(comment.id) ? comment.id : (byOverleafId.get(comment.id) ?? ids.revived.get(comment.id) ?? comment.id);
		present.add(texId);
		ids.comments.set(texId, { threadId: comment.id, docId: comment.docId });
		const thread = threads.get(texId);
		if (!thread) {
			if (!ids.retired.has(texId) && !opened.has(texId)) {
				events.push(...openEvents(comment, texId, textOf(comment.docId), ids, at));
				ids.revived.delete(comment.id);
			}
			continue;
		}
		events.push(...messageEvents(comment, thread, ids, at));
		if (thread.resolved !== comment.resolved)
			events.push(resolveEvent({ thread: texId, resolved: comment.resolved, by: comment.resolvedBy, at }));
		events.push(...anchorEvents(comment, thread, textOf(comment.docId), at));
	}
	for (const thread of log) {
		if (!scope.listed || isSuggestion(thread) || present.has(thread.id)) continue;
		if (!isOverleafId(thread.id) || !scope.liveFiles.has(thread.file)) continue;
		events.push(deleteEvent({ thread: thread.id, by: '', at }));
		ids.retire(thread.id);
	}
	return events;
}
