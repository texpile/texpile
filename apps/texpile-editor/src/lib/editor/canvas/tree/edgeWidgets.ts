// widgets before or after a top-level block, drawn in a wrapper around it, outside whatever the block wears
import type { Decoration } from 'prosemirror-view';
import { drawDetached } from './detachedNodes';
import type { FaceElement } from './faceElement';
import type { NodeViewDesc, ViewDescBuild } from './nodeViewDesc';
import { WidgetViewDesc } from './widgetViewDesc';

export type BlockEdgeWidgets = { before: readonly Decoration[]; after: readonly Decoration[] };

const held = new WeakMap<NodeViewDesc, { before: WidgetViewDesc[]; after: WidgetViewDesc[] }>();

function wrapped(desc: NodeViewDesc, build: ViewDescBuild): FaceElement {
	if (desc.dom !== desc.nodeDOM) return desc.nodeDOM.parentNode as FaceElement;
	const wrapper = build.tools.el('div');
	desc.wrapDom(wrapper);
	return wrapper;
}

function reuseWidgets(old: WidgetViewDesc[], widgets: readonly Decoration[], build: ViewDescBuild, base: () => number): WidgetViewDesc[] {
	return widgets.map(
		(widget) =>
			old.find((one) => one.sameWidget(widget)) ??
			WidgetViewDesc.create(widget, 0, base, build.scope, (fragment) => drawDetached(fragment, build, base))
	);
}

export function drawBlockEdges(
	desc: NodeViewDesc,
	widgets: BlockEdgeWidgets,
	build: ViewDescBuild,
	from: () => number,
	to: () => number
): void {
	const old = held.get(desc) ?? { before: [], after: [] };
	if (!widgets.before.length && !widgets.after.length && !old.before.length && !old.after.length) return;
	const next = { before: reuseWidgets(old.before, widgets.before, build, from), after: reuseWidgets(old.after, widgets.after, build, to) };
	for (const one of [...old.before, ...old.after]) {
		if (next.before.includes(one) || next.after.includes(one)) continue;
		one.dom?.remove();
		one.destroy();
	}
	held.set(desc, next);
	if (!next.before.length && !next.after.length) return;
	const parent = wrapped(desc, build);
	for (const one of next.before) if (one.dom) parent.insertBefore(one.dom, desc.nodeDOM);
	for (const one of next.after) if (one.dom) parent.appendChild(one.dom);
}
