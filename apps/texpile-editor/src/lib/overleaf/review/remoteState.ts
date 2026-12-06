import type { OverleafThread } from './overleafReviewApi';
import type { ReviewNames } from './reviewNames';
import { suggestionsOf } from './overleafSuggestions';
import type { RemoteComment, RemoteSuggestion, ReviewDocView } from './reviewTypes';

function iso(time: number | string | undefined): string {
	return time === undefined ? '' : new Date(time).toISOString();
}

/** Overleaf's comment threads that sit on text of a joined doc */
export function remoteComments(threads: Record<string, OverleafThread>, docs: ReviewDocView[], names: ReviewNames): RemoteComment[] {
	const out: RemoteComment[] = [];
	for (const doc of docs) {
		for (const range of doc.ranges.comments) {
			const thread = threads[range.op.t];
			if (!thread?.messages?.length) continue;
			names.remember(thread.resolved_by_user);
			for (const message of thread.messages) names.remember(message.user);
			out.push({
				id: range.op.t,
				docId: doc.id,
				path: doc.path,
				from: range.op.p,
				to: range.op.p + range.op.c.length,
				resolved: thread.resolved === true,
				resolvedBy: thread.resolved_by_user_id ? names.nameOf(thread.resolved_by_user_id) : '',
				messages: thread.messages.map((message) => ({
					id: message.id,
					content: message.content,
					at: iso(message.timestamp),
					by: names.nameOf(message.user_id)
				}))
			});
		}
	}
	return out;
}

export async function remoteSuggestions(docs: ReviewDocView[], names: ReviewNames): Promise<RemoteSuggestion[]> {
	const found = docs.flatMap((doc) => suggestionsOf(doc.ranges, doc.text).map((s) => ({ ...s, docId: doc.id, path: doc.path })));
	await names.learn(found.map((s) => s.userId));
	return found.map((s) => ({ ...s, at: s.at ? iso(s.at) : '', by: names.nameOf(s.userId) }));
}
