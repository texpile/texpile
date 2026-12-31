// the open file's text against what the editor shows of it, which lags behind other people's words
import { carryGestures, carryGesturesThrough, type TextSpan } from '$lib/comments/editGestures';
import { commonEnds } from '$lib/comments/suggestHunks';
import type { EditedPlaces } from '$lib/comments/activeSuggestions.svelte';
import type { SuggestionsDeps } from './suggestionsDeps';

const WAIT_MS = 50;
const TRIES = 40;

type OpenText = Pick<SuggestionsDeps, 'activeText' | 'fileText'>;

/** an editor's text without the words that just came in would read as the reader deleting them */
export function fileTextNow(open: OpenText): string {
	return open.fileText?.() ?? open.activeText();
}

/** other people's words are in the editor too, where a decision or an agent's edit goes in */
export async function editorCaughtUp(open: OpenText): Promise<void> {
	for (let n = 0; n < TRIES && open.activeText() !== fileTextNow(open); n++) await new Promise((r) => setTimeout(r, WAIT_MS));
}

export function gesturesAfter(gestures: TextSpan[], places: EditedPlaces | null, before: string, after: string): TextSpan[] {
	if (places?.before === before && places.after === after) return carryGesturesThrough(gestures, places.changes);
	return carryGestures(gestures, before, after);
}

export function onlySpaceBetween(before: string | undefined, after: string): boolean {
	if (before === undefined) return false;
	const { start, end } = commonEnds(before, after);
	return before.length - end === start && /^\s+$/.test(after.slice(start, after.length - end));
}
