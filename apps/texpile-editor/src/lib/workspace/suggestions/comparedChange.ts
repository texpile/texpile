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
import { oldVersion, restoresFrom } from './oldVersionRestores';
import type { Node as PMNode } from 'prosemirror-model';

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
): ComparedSuggestions & { drawnIn?: PMNode } {
	const recorded = how.visual && recordedSuggestions(before, after, how.visual, author, mode);
	// the visual editor holds these as drawn; a text compare's ids are its own, and the editor builds them
	if (recorded) return { ...recorded, drawnIn: how.visual?.doc };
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

/**
 * the suggestions the visual editor's record leaves. Suggesting never changes the old version, so where the editor
 * writes a removed word with other bytes (a line break, a space) the restores are read off the old version instead
 */
export function recordedSuggestions(
	before: { text: string; placed: PlacedSuggestion[] },
	after: string,
	visual: VisualSuggestions,
	author: string,
	mode: EditMode
): ComparedSuggestions | null {
	const recorded = recordedVisually(before, after, visual, author, suggestionVisibility.current.hidden);
	if (!recorded || mode !== 'suggesting') return recorded;
	const old = oldVersion(before.text, before.placed);
	if (old === null) return null;
	if (oldVersion(after, recorded.placed) === old) return recorded;
	const placed = restoresFrom(old, after, recorded.placed);
	if (!placed) return null;
	const changed = new Set(recorded.changes.map((c) => c.id));
	const was = new Map(recorded.placed.map((s) => [s.id, s.restore]));
	const revised = placed.filter((s) => s.restore !== was.get(s.id) && !changed.has(s.id)).map((s) => ({ t: 'revise' as const, id: s.id }));
	return { placed, changes: [...recorded.changes, ...revised] };
}
