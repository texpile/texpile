import type { Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { sanitizeLabel } from './label';
import { labelTaken } from './labelTaken';
import { announceLabelRenamed, repointRefs } from './repointRefs';

/** sets the `label` attr of the node at `getPos()` and moves every reference with it; returns the name it now has */
export function renameNodeLabel(view: EditorView, getPos: () => number | undefined, node: Node, typed: string): string {
	const pos = getPos();
	const from = String(node.attrs.label ?? '');
	const to = sanitizeLabel(typed);
	if (pos === undefined || to === from || (to && labelTaken(view.state.doc, to, pos))) return from;
	const tr = view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, label: to || null });
	if (from && to) repointRefs(tr, view.state.doc, from, to);
	view.dispatch(tr);
	if (from && to) announceLabelRenamed(from, to);
	return to;
}
