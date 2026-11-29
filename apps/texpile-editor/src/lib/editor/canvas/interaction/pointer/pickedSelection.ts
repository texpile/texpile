import type { Selection } from 'prosemirror-state';
import type { VisualView } from '../../contracts/viewTypes';

/** a node a right press or the block handle selected: the formula session that would start from it waits */
const picked = new WeakMap<VisualView, Selection>();

export function markPickedSelection(view: VisualView, selection: Selection): void {
	picked.set(view, selection);
}

export function forgetPickedSelection(view: VisualView): void {
	picked.delete(view);
}

export function isPickedSelection(view: VisualView): boolean {
	return picked.get(view)?.eq(view.state.selection) ?? false;
}
