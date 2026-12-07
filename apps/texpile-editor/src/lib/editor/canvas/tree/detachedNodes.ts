// nodes no document holds (a suggestion's removed blocks), drawn by the same views as the document's own
import { DOMSerializer, Fragment, type Node as PMNode } from 'prosemirror-model';
import { DecorationSet } from 'prosemirror-view';
import type { DocumentCounters } from '../contracts/faceTypes';
import type { VisualView } from '../contracts/viewTypes';
import { serializeFaceFragment } from './faceDocument';
import type { FaceElement } from './faceElement';
import { NodeViewDesc, type ViewDescBuild } from './nodeViewDesc';

function drawNode(node: PMNode, offset: number, build: ViewDescBuild): NodeViewDesc {
	return NodeViewDesc.create(node, [], DecorationSet.empty, { parent: null, offset, base: () => 0 }, build);
}

// the layout reads a textblock's text from the document by position, so a detached one holds its text itself
function holdText(desc: NodeViewDesc, build: ViewDescBuild, serializer: DOMSerializer): void {
	const hole = desc.contentDOM;
	if (hole && desc.node.isTextblock) {
		hole.textContent = '';
		hole.hole = false;
		desc.node.forEach((child) => {
			hole.appendChild(child.isText ? serializeFaceFragment(serializer, Fragment.from(child)) : drawNode(child, 0, build).dom);
		});
		return;
	}
	for (const child of desc.children) if (child instanceof NodeViewDesc) holdText(child, build, serializer);
}

/** views that read the document read one holding only these nodes; counters count as at `at`, where they are shown */
export function drawDetached(fragment: Fragment, build: ViewDescBuild, at: () => number): FaceElement {
	const live = build.view.state;
	const state = Object.create(live, { doc: { value: live.schema.topNodeType.create(null, fragment) } });
	const view = Object.create(build.view, { state: { value: state } }) as VisualView;
	const counters: DocumentCounters = { at: (pos, name) => build.scope.counters.at(at() + pos, name) };
	const detached: ViewDescBuild = {
		...build,
		view,
		scope: { ...build.scope, counters },
		tools: { ...build.tools, counters },
		selectedPos: null,
		shallow: false,
		overlaid: undefined
	};
	const serializer = DOMSerializer.fromSchema(live.schema);
	const host = build.tools.el(fragment.firstChild?.isInline ? 'span' : 'div');
	fragment.forEach((node, offset) => {
		const desc = drawNode(node, offset, detached);
		holdText(desc, detached, serializer);
		host.appendChild(desc.dom);
	});
	return host;
}
