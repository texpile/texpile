// Where the Refine card is open: beside whatever asked for it, or nowhere
import { box } from '$lib/runes/box.svelte';
import { editorViewStore, sourceCmView } from '$lib/stores/editorStore';
import { refiner } from './selectionRefiner';

/** `write`: nothing was selected, so the card asks for new text at the caret */
export const refineCard = box<{ anchor: DOMRect; write: boolean } | null>(null);

/** a box to sit against: the toolbar's button, or the selected text for a card opened from the menu */
export function openRefineCard(anchor: DOMRect, write = false): void {
	const r = refiner.current;
	if (!r?.available || r.busy) return;
	refineCard.current = { anchor, write };
}

/** `refocus` after Escape or a sent instruction, which leave the caret in the card's box */
export function closeRefineCard(refocus = false): void {
	refineCard.current = null;
	if (!refocus) return;
	const visual = editorViewStore.current;
	if (visual?.dom.checkVisibility()) visual.focus();
	else sourceCmView.current?.focus();
}
