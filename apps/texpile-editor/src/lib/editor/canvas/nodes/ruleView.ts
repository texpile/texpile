// a divider: the line in the middle of a box tall enough to click
import type { CanvasNodeViewConstructor } from '../contracts/nodeViewTypes';
import { setLook } from '../tree/faceStyle';
import { RULE_LINE_LOOK } from '../style/base/coreNodeLooks';

export function ruleNodeView(...[node, view]: Parameters<CanvasNodeViewConstructor>): ReturnType<CanvasNodeViewConstructor> {
	const { build } = view.canvas;
	const dom = build.el('div');
	setLook(dom.appendChild(build.el('div')), RULE_LINE_LOOK);
	return { dom, update: (next) => next.sameMarkup(node) };
}
