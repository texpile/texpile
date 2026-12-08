// the suggestions the visual editor holds in its document, as the file's next record
import type { ComparedSuggestions, PlacedSuggestion, SuggestionChange } from '$lib/comments/suggestCompare';
import { commonEnds } from '$lib/comments/suggestHunks';
import type { VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';

/**
 * Taken as the document holds them, with nothing compared. A suggestion it could not draw (`undrawn`) is carried past
 * the edit; one it drew and no longer holds was taken back by the edit. Null when the edit reaches one it could not
 * draw: the text compare reads that edit
 */
export function recordedVisually(
	before: { text: string; placed: readonly PlacedSuggestion[] },
	text: string,
	visual: VisualSuggestions,
	me: string,
	undrawn: ReadonlySet<string>
): ComparedSuggestions | null {
	const byId = new Map(before.placed.map((s) => [s.id, s]));
	const placed: PlacedSuggestion[] = [];
	const changes: SuggestionChange[] = [];
	const { start, end } = commonEnds(before.text, text);
	const shift = text.length - before.text.length;
	// one the edit did not reach stays as the log has it: reading it off the document again can only coarsen it
	function untouched(s: PlacedSuggestion): PlacedSuggestion | null {
		if (s.to < start) return s;
		return s.from > before.text.length - end ? { ...s, from: s.from + shift, to: s.to + shift } : null;
	}
	for (const e of visual.entries) {
		const was = byId.get(e.id);
		const kept = was && untouched(was);
		if (kept) {
			placed.push(kept);
			continue;
		}
		placed.push({ ...e, author: was?.author ?? me });
		if (!was) changes.push({ t: 'open', id: e.id });
		else if (was.restore !== e.restore || before.text.slice(was.from, was.to) !== text.slice(e.from, e.to))
			changes.push({ t: 'revise', id: e.id });
	}
	for (const s of before.placed) {
		if (placed.some((p) => p.id === s.id)) continue;
		if (!undrawn.has(s.id) || visual.ids.has(s.id)) changes.push({ t: 'withdraw', id: s.id });
		else if (s.to <= start) placed.push(s);
		else if (s.from >= before.text.length - end) placed.push({ ...s, from: s.from + shift, to: s.to + shift });
		else return null;
	}
	placed.sort((x, y) => x.from - y.from || x.to - y.to);
	return { placed, changes };
}
