// the reader's own typing in Suggesting, drawn as a suggestion in the frame it is typed; the comparison that follows replaces it
import type { DrawnSuggestion } from './activeSuggestions.svelte';

/** one change at one place, in positions of the text before it */
export type TypedChange = { from: number; to: number; inserted: string; deleted: string };

/** a new suggestion of its own, words struck beside an own suggestion's, or nothing to draw before the comparison */
export type TypedDrawing = { kind: 'new' } | { kind: 'join'; index: number; at: 'start' | 'end' } | null;

export function drawTypedChange<T extends DrawnSuggestion>(ranges: readonly T[], c: TypedChange, struck: (r: T) => boolean): TypedDrawing {
	// a space alone waits for the comparison, which may leave it out
	if (!c.deleted && !/\S/.test(c.inserted)) return null;
	if (!c.inserted && !c.deleted) return null;
	for (const [index, r] of ranges.entries()) {
		if (r.to > r.from && (c.to > c.from ? c.from < r.to && c.to > r.from : r.from < c.from && c.from < r.to)) return null;
		// typing at the edge of an own suggestion already extends it
		if (r.mine && c.inserted && (c.from === r.to || c.to === r.from)) return null;
		if (!struck(r)) continue;
		if (!c.inserted && r.mine && c.to === r.from) return { kind: 'join', index, at: 'start' };
		if (!c.inserted && r.mine && r.to === r.from && c.from === r.from) return { kind: 'join', index, at: 'end' };
		if (r.from >= c.from && r.from <= c.to) return null;
	}
	return { kind: 'new' };
}

let drawn = 0;

export function typedSuggestionId(): string {
	return `typing-${++drawn}`;
}
