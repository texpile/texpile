// widgets before a top-level block, drawn in a wrapper above it, outside whatever the block wears
import type { Decoration } from 'prosemirror-view';
import { drawDetached } from './detachedNodes';
import type { FaceElement } from './faceElement';
import type { NodeViewDesc, ViewDescBuild } from './nodeViewDesc';
import { WidgetViewDesc } from './widgetViewDesc';

const held = new WeakMap<NodeViewDesc, WidgetViewDesc[]>();

function wrapped(desc: NodeViewDesc, build: ViewDescBuild): FaceElement {
	if (desc.dom !== desc.nodeDOM) return desc.nodeDOM.parentNode as FaceElement;
	const wrapper = build.tools.el('div');
	desc.wrapDom(wrapper);
	return wrapper;
}

export function drawLeading(desc: NodeViewDesc, widgets: readonly Decoration[], build: ViewDescBuild, base: () => number): void {
	const old = held.get(desc) ?? [];
	if (!widgets.length && !old.length) return;
	const next = widgets.map(
		(widget) =>
			old.find((one) => one.sameWidget(widget)) ??
			WidgetViewDesc.create(widget, 0, base, build.scope, (fragment) => drawDetached(fragment, build, base))
	);
	for (const one of old) {
		if (next.includes(one)) continue;
		one.dom?.remove();
		one.destroy();
	}
	held.set(desc, next);
	if (!next.length) return;
	const parent = wrapped(desc, build);
	for (const one of next) if (one.dom) parent.insertBefore(one.dom, desc.nodeDOM);
}
