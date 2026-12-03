import { buildAnchor, resolveExactly } from '$lib/comments/anchorSearch';
import { anchorEvent, openEvent, resolveEvent, type CommentEvent, type CommentThread, type SuggestionDecision } from '$lib/comments/log';
import { isOpenSuggestion } from '$lib/comments/suggest';
import { isOverleafId, type ReviewIds } from './reviewIds';
import type { RemoteSuggestion } from './reviewTypes';

/** how a tracked change left Overleaf, read from the text it left behind */
export function decisionOf(thread: CommentThread, text: string, accepted: boolean): SuggestionDecision {
	const { prefix, quote, suffix } = thread.anchor;
	const restore = thread.restore ?? '';
	function holds(words: string): boolean {
		return text.includes(prefix + words + suffix);
	}
	if (restore !== '' && holds(restore) && (quote === '' || !holds(quote))) return 'rejected';
	if (accepted) return 'accepted';
	return holds(quote) ? 'closed' : 'rejected';
}

/** what the log needs to say what Overleaf's tracked changes say */
export function suggestionEvents(
	remote: RemoteSuggestion[],
	log: CommentThread[],
	ids: ReviewIds,
	textOf: (docId: string) => string,
	accepted: ReadonlySet<string>,
	at: string,
	scope: { opened: ReadonlySet<string>; docOfFile: (file: string) => string | undefined }
): CommentEvent[] {
	const events: CommentEvent[] = [];
	const threads = new Map(log.map((t) => [t.id, t]));
	const present = new Set<string>();
	for (const s of remote) {
		present.add(s.key);
		ids.suggestions.set(s.key, { changeIds: s.changeIds, docId: s.docId });
		const thread = threads.get(s.key);
		const text = textOf(s.docId);
		if (!thread) {
			if (ids.retired.has(s.key) || scope.opened.has(s.key)) continue;
			events.push(
				openEvent({
					id: s.key,
					file: s.path,
					by: s.by,
					body: '',
					anchor: buildAnchor(text, s.from, s.to),
					at: s.at || at,
					restore: s.restore
				})
			);
			continue;
		}
		if (!isOpenSuggestion(thread)) continue;
		const found = resolveExactly(text, thread.anchor);
		const moved = !found || found.from !== s.from || found.to !== s.to;
		if (!moved && thread.restore === s.restore && thread.file === s.path) continue;
		events.push(
			anchorEvent({
				thread: s.key,
				anchor: buildAnchor(text, s.from, s.to),
				file: thread.file === s.path ? undefined : s.path,
				restore: s.restore,
				by: s.by,
				at
			})
		);
	}
	for (const thread of log) {
		if (present.has(thread.id) || !isOpenSuggestion(thread) || !isOverleafId(thread.id)) continue;
		const docId = ids.suggestions.get(thread.id)?.docId ?? scope.docOfFile(thread.file);
		if (!docId) continue;
		const known = ids.suggestions.get(thread.id);
		const done = known ? known.changeIds.some((id) => accepted.has(id)) : true;
		events.push(resolveEvent({ thread: thread.id, resolved: true, decision: decisionOf(thread, textOf(docId), done), by: '', at }));
		ids.retire(thread.id);
	}
	return events;
}
