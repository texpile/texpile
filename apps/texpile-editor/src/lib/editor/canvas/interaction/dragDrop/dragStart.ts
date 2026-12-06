// prosemirror-view's dragstart on the canvas: the node or the selection as the clipboard writes it
import { NodeSelection } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import type { ViewDragging, VisualView } from '../../contracts/viewTypes';
import { dragMoves } from './dropSlice';

/** `source` is what the press may drag: a node it is on, or the selection it is in; returns what view.dragging holds */
export function startDrag(view: VisualView, event: DragEvent, source: { node: PMNode; pos: number } | 'range'): ViewDragging | null {
	const transfer = event.dataTransfer;
	if (!transfer) return null;
	const node = source === 'range' ? undefined : NodeSelection.create(view.state.doc, source.pos);
	const { dom, text, slice } = view.serializeForClipboard((node ?? view.state.selection).content());
	transfer.clearData();
	transfer.setData('text/html', dom.innerHTML);
	transfer.effectAllowed = 'copyMove';
	transfer.setData('text/plain', text);
	return { slice, move: dragMoves(view, event), node };
}
