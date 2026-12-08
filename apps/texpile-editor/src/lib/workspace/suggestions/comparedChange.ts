// the suggestions an edit to the open file leaves
import {
	compareSuggestions,
	type ComparedSuggestions,
	type EditMode,
	type PlacedSuggestion,
	type TypingSide,
	type WhitespaceChanges
} from '$lib/comments/suggestCompare';
import type { TextSpan } from '$lib/comments/editGestures';
import { dialectWhitespace } from '$lib/comments/suggestHunks';
import { suggestionVisibility, type VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { recordedVisually } from './visualSuggestions';

/** a change as the reader made it: where, which side of old words, and whether an undo or a redo made it */
export type ComparedChange = {
	gestures: TextSpan[];
	sides: Record<string, TypingSide>;
	whitespace: WhitespaceChanges;
	stepped: boolean;
	/** what the visual editor holds, taken as it is */
	visual: VisualSuggestions | null;
};

export function suggestionsAfter(
	file: string,
	before: { text: string; placed: PlacedSuggestion[] },
	after: string,
	mode: EditMode,
	author: string,
	how: ComparedChange
): ComparedSuggestions {
	const recorded = how.visual && recordedSuggestions(before, after, how.visual, author, mode);
	if (recorded) return recorded;
	return compareSuggestions({
		before: before.text,
		after,
		pending: before.placed,
		mode,
		author,
		gestures: how.gestures,
		sides: how.sides,
		whitespace: dialectWhitespace(file, how.whitespace),
		newId: () => crypto.randomUUID()
	});
}

/** the suggestions the visual editor's record leaves; suggesting never changes the old version, so a record that would is null */
export function recordedSuggestions(
	before: { text: string; placed: PlacedSuggestion[] },
	after: string,
	visual: VisualSuggestions,
	author: string,
	mode: EditMode
): ComparedSuggestions | null {
	const recorded = recordedVisually(before, after, visual, author, suggestionVisibility.current.hidden);
	return recorded && (mode !== 'suggesting' || keepsOldVersion(before, after, recorded.placed)) ? recorded : null;
}

function keepsOldVersion(before: { text: string; placed: PlacedSuggestion[] }, after: string, placed: PlacedSuggestion[]): boolean {
	const old = oldVersion(after, placed);
	return old !== null && old === oldVersion(before.text, before.placed);
}

function oldVersion(text: string, placed: readonly PlacedSuggestion[]): string | null {
	let out = '';
	let at = 0;
	for (const s of [...placed].sort((x, y) => x.from - y.from || x.to - y.to)) {
		if (s.from < at || s.to > text.length) return null;
		out += text.slice(at, s.from) + s.restore;
		at = s.to;
	}
	return out + text.slice(at);
}
