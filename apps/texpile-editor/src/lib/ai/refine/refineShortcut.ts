// the Refine command: the Refine card over the selected text, at the caret to write new text when nothing is selected, or
// Preferences while no agent can refine
import { editorViewStore, sourceCmView } from '$lib/stores/editorStore';
import { selectionBox, selectionFirstLine } from '$lib/editor/visual/contextMenu/selectionBox';
import { openPreferencesAt } from '$lib/stores/dialogStore';
import { refiner } from './selectionRefiner';
import { openRefineCard } from './refineCardState.svelte';
import { domSelectionRect } from './refineMenu';

export function refineCommandOffered(source: boolean): boolean {
	const r = refiner.current;
	const view = source ? sourceCmView.current : editorViewStore.current;
	return !!r && !!view && (r.needsAgent || (r.available && !r.busy));
}

function sourceCaretBox(): DOMRect | null {
	const cm = sourceCmView.current;
	const at = cm && cm.coordsAtPos(cm.state.selection.main.head);
	return at ? new DOMRect(at.left, at.top, 1, at.bottom - at.top) : null;
}

export function openRefineAtSelection(source: boolean): void {
	if (refiner.current?.needsAgent) return openPreferencesAt('ai');
	const write = source ? !!sourceCmView.current?.state.selection.main.empty : !!editorViewStore.current?.state.selection.empty;
	const view = editorViewStore.current;
	const box = source ? (write ? sourceCaretBox() : domSelectionRect()) : view && (write ? selectionFirstLine(view) : selectionBox(view));
	if (box) openRefineCard(box, write);
}
