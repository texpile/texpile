// nodes no document holds (a suggestion's removed blocks), drawn by the same views as the document's own
import { DOMSerializer, Fragment, Slice, type Node as PMNode } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';
import { DecorationSet, type Decoration, type DecorationSource } from 'prosemirror-view';
import type { DocumentCounters } from '../contracts/faceTypes';
import type { VisualView } from '../contracts/viewTypes';
import { groupDecorationSources } from './decorationElements';
import { serializeFaceFragment } from './faceDocument';
import type { FaceElement } from './faceElement';
import { NodeViewDesc, type ViewDescBuild } from './nodeViewDesc';

/** a plugin's decorations for a document it keeps no state of (a plugin spec's `decorateDetached`): numbers and table rules */
export type DecorateDetached = (doc: PMNode) => DecorationSet;

type DetachedDecorations = { sets: readonly DecorationSet[]; at: number; top: boolean };

const NO_DECORATIONS: DetachedDecorations = { sets: [], at: 0, top: false };

// the nodes put back where they stood, so a heading counts as the number it had
function decorationsOf(live: EditorState, fragment: Fragment, at: number): DetachedDecorations {
	const decorate = live.plugins.flatMap((plugin) =>
		plugin.spec.decorateDetached ? [plugin.spec.decorateDetached as DecorateDetached] : []
	);
	if (!decorate.length) return NO_DECORATIONS;
	try {
		const doc = live.doc.replace(at, at, new Slice(fragment, 0, 0));
		return { sets: decorate.map((one) => one(doc)), at, top: doc.resolve(at).depth === 0 };
	} catch {
		return NO_DECORATIONS;
	}
}

function outerOf(found: DetachedDecorations, pos: number, node: PMNode): Decoration[] {
	const end = pos + node.nodeSize;
	return found.sets.flatMap((set) => set.find(pos, end, () => true).filter((d) => d.from === pos && d.to === end));
}

function innerOf(found: DetachedDecorations, pos: number, node: PMNode): DecorationSource {
	return found.top ? groupDecorationSources(found.sets.map((set) => set.forChild(pos, node))) : DecorationSet.empty;
}

function drawNode(
	node: PMNode,
	offset: number,
	build: ViewDescBuild,
	outer: readonly Decoration[] = [],
	inner: DecorationSource = DecorationSet.empty
): NodeViewDesc {
	return NodeViewDesc.create(node, outer, inner, { parent: null, offset, base: () => 0 }, build);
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
	const found = decorationsOf(live, fragment, at());
	fragment.forEach((node, offset) => {
		const pos = found.at + offset;
		const desc = drawNode(node, offset, detached, outerOf(found, pos, node), innerOf(found, pos, node));
		holdText(desc, detached, serializer);
		host.appendChild(desc.dom);
	});
	return host;
}
