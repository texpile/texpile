// a block quote with the toolbar's quotation mark in its indent
import type { CanvasBuildHelpers, CanvasNodeViewConstructor } from '../contracts/nodeViewTypes';
import type { FaceElement } from '../tree/faceElement';
import { setLook } from '../tree/faceStyle';
import { QUOTE_MARK_LOOK, QUOTE_MARK_PX } from '../style/base/coreNodeLooks';

/** the mark of a positioned box indented by QUOTE_INDENT */
export function quoteMark(build: CanvasBuildHelpers): FaceElement {
	const mark = build.icon('quote', QUOTE_MARK_PX);
	mark.generated = true;
	setLook(mark, QUOTE_MARK_LOOK);
	return mark;
}

export function quoteNodeView(...[node, view]: Parameters<CanvasNodeViewConstructor>): ReturnType<CanvasNodeViewConstructor> {
	const { build } = view.canvas;
	const dom = build.el('blockquote', 'blockquote');
	dom.appendChild(quoteMark(build));
	const content = dom.appendChild(build.el('div'));
	return { dom, contentDOM: content, update: (next) => next.sameMarkup(node) };
}
