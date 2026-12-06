import { NodeSelection, type Transaction } from 'prosemirror-state';
import type { VisualView } from '$lib/editor/canvas';

/** the width a picture is sized against: a figure's own column, the line a picture in the text sits in */
export function pictureColumnWidth(view: VisualView, pos: number): number | null {
	const $pos = view.state.doc.resolve(pos);
	return view.canvas.geometry.nodeRect($pos.parent.inlineContent ? $pos.before() : pos)?.rect.width ?? null;
}

export function isPictureNode(name: string | undefined): boolean {
	return name === 'image' || name === 'inline_image';
}

/** a picture in the line changed in place stays selected whole, as a figure does */
export function keepSelected(view: VisualView, tr: Transaction, pos: number): Transaction {
	const { selection } = view.state;
	return selection instanceof NodeSelection && selection.from === pos ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr;
}
