// cards as the document has its suggestions now: a new one before the log records it, words as they are typed
import type { CommentThread } from '$lib/comments/log';
import { isOpenSuggestion } from '$lib/comments/suggest';
import type { LiveWords } from '$lib/editor/visual/suggest/suggestLiveWords';

function withWords(t: CommentThread, w: LiveWords): CommentThread {
	// a format change keeps the same words, and a chip's card reads its source
	if (!w.plain || w.added === w.removed) return t;
	return { ...t, anchor: { ...t.anchor, quote: w.added }, restore: w.removed };
}

function drawnOnly(id: string, w: LiveWords, file: string, by: string): CommentThread {
	const at = new Date().toISOString();
	return {
		id,
		file,
		anchor: { quote: w.added, prefix: '', suffix: '', start: 0, end: 0 },
		resolved: false,
		messages: [{ id: `${id}-live`, at, by, body: '' }],
		restore: w.removed
	};
}

export function liveCards(
	threads: CommentThread[],
	live: ReadonlyMap<string, LiveWords>,
	file: string | null,
	by: string
): CommentThread[] {
	if (!live.size) return threads;
	const known = new Set(threads.map((t) => t.id));
	const out = threads.map((t) => {
		const w = isOpenSuggestion(t) ? live.get(t.id) : undefined;
		return w ? withWords(t, w) : t;
	});
	if (file) for (const [id, w] of live) if (!known.has(id)) out.push(drawnOnly(id, w, file, by));
	return out;
}
