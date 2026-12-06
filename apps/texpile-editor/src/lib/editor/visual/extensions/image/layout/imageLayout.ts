import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { NodeSelection } from 'prosemirror-state';

export type ImageLayout = 'inText' | 'figure' | 'spanColumns' | 'sideBySide';

type Neighbor = { pos: number; node: PMNode };

function panelWidth(count: number): string {
	return (Math.floor(96 / count) / 100).toFixed(2);
}

function panelTemplate(images: PMNode[]): string {
	const panels = images.map((image, i) =>
		[
			`\\TexpilePanelOpen{${i}}\\begin{subfigure}{${panelWidth(images.length)}\\linewidth}`,
			'\\centering',
			`\\TexpilePanelImageSlot{${i}}`,
			...(image.content.size ? [`\\caption{\\TexpilePanelCaptionSlot{${i}}}`] : []),
			`\\end{subfigure}\\TexpilePanelClose{${i}}`
		].join('\n')
	);
	return `\\begin{figure}[h]\n\\centering\n${panels.join('\n\\hfill\n')}\n\\TexpileFigCaptionSlot\n\\TexpileFigLabelSlot\n\\end{figure}`;
}

export function imageLayoutAt(state: EditorState, pos: number): ImageLayout {
	const $pos = state.doc.resolve(pos);
	const node = $pos.nodeAfter;
	if ($pos.parent.type.name === 'figure_group') return 'sideBySide';
	// the serializer keeps a bare picture bare until its caption has words
	if (node?.attrs.bareOriginal && !(node.attrs.showCaption !== false && node.content.size)) return 'inText';
	return node?.attrs.spanning ? 'spanColumns' : 'figure';
}

function isPicture(node: PMNode | null | undefined): boolean {
	return !!node && (node.type.name === 'image' || node.type.name === 'figure_group');
}

/** the picture or figure group right before or after the image, the next one first */
function neighborOf(state: EditorState, pos: number): Neighbor | null {
	const $pos = state.doc.resolve(pos);
	const node = $pos.nodeAfter;
	if (!node || $pos.parent.type.name === 'figure_group') return null;
	const after = $pos.parent.maybeChild($pos.index() + 1);
	if (isPicture(after)) return { pos: pos + node.nodeSize, node: after! };
	const before = $pos.index() > 0 ? $pos.parent.child($pos.index() - 1) : null;
	if (isPicture(before)) return { pos: pos - before!.nodeSize, node: before! };
	return null;
}

export function imageLayoutsOffered(state: EditorState, pos: number, twoColumn: boolean): ImageLayout[] {
	const current = imageLayoutAt(state, pos);
	const layouts: ImageLayout[] = ['inText', 'figure'];
	if (twoColumn) layouts.push('spanColumns');
	if (current === 'sideBySide' || neighborOf(state, pos)) layouts.push('sideBySide');
	return layouts;
}

function standalone(image: PMNode, layout: ImageLayout): PMNode {
	const attrs = { ...image.attrs, figureTemplate: null, spanning: layout === 'spanColumns' };
	if (layout === 'inText') return image.type.create({ ...attrs, bareOriginal: true, showCaption: false }, image.content, image.marks);
	return image.type.create({ ...attrs, bareOriginal: false, showCaption: true, numbered: true }, image.content, image.marks);
}

function panel(image: PMNode): PMNode {
	return image.type.create(
		{
			...image.attrs,
			figureTemplate: null,
			bareOriginal: false,
			spanning: false,
			numbered: false,
			showCaption: image.content.size > 0,
			options: 'width=\\linewidth'
		},
		image.content,
		image.marks
	);
}

function groupOf(schema: Schema, images: PMNode[], caption: PMNode | null, label: unknown): PMNode {
	return schema.nodes.figure_group.create({ figureTemplate: panelTemplate(images), label: label ?? null }, [
		...images.map(panel),
		caption ?? schema.nodes.figure_caption.create()
	]);
}

function join(state: EditorState, pos: number, image: PMNode): Transaction | null {
	const near = neighborOf(state, pos);
	if (!near) return null;
	const { schema } = state;
	const before = near.pos < pos;
	const from = Math.min(pos, near.pos);
	const to = Math.max(pos + image.nodeSize, near.pos + near.node.nodeSize);
	let group: PMNode;
	if (near.node.type.name === 'figure_group') {
		const images: PMNode[] = [];
		let caption: PMNode | null = null;
		near.node.forEach((child) => (child.type.name === 'image' ? images.push(child) : (caption = child)));
		group = groupOf(schema, before ? [...images, image] : [image, ...images], caption, near.node.attrs.label);
	} else {
		// each picture keeps its caption as its own (a) and (b), and the figure's caption starts empty
		group = groupOf(schema, before ? [near.node, image] : [image, near.node], null, near.node.attrs.label ?? image.attrs.label);
	}
	const tr = state.tr.replaceWith(from, to, group);
	return tr.setSelection(NodeSelection.create(tr.doc, from));
}

/** the image leaves its group: placed after it, and a group left with one picture turns back into a figure */
function leave(state: EditorState, pos: number, image: PMNode, layout: ImageLayout): Transaction {
	const $pos = state.doc.resolve(pos);
	const group = $pos.parent;
	const groupPos = $pos.before();
	const rest: PMNode[] = [];
	let caption: PMNode | null = null;
	group.forEach((child, _offset, i) => {
		if (i === $pos.index()) return;
		if (child.type.name === 'image') rest.push(child);
		else caption = child;
	});
	const out = standalone(image, layout);
	let kept: PMNode;
	if (rest.length === 1) {
		const last = rest[0];
		const words = last.content.size ? last.content : ((caption as PMNode | null)?.content ?? last.content);
		kept = last.type.create(
			{ ...last.attrs, options: null, numbered: true, showCaption: true, label: group.attrs.label ?? last.attrs.label },
			words,
			last.marks
		);
	} else {
		kept = groupOf(state.schema, rest, caption, group.attrs.label);
	}
	const tr = state.tr.replaceWith(groupPos, groupPos + group.nodeSize, [kept, out]);
	return tr.setSelection(NodeSelection.create(tr.doc, groupPos + kept.nodeSize));
}

export function imageLayoutChange(state: EditorState, pos: number, layout: ImageLayout): Transaction | null {
	const image = state.doc.nodeAt(pos);
	if (!image || layout === imageLayoutAt(state, pos)) return null;
	if (layout === 'sideBySide') return join(state, pos, image);
	if (state.doc.resolve(pos).parent.type.name === 'figure_group') return leave(state, pos, image, layout);
	const tr = state.tr.replaceWith(pos, pos + image.nodeSize, standalone(image, layout));
	return tr.setSelection(NodeSelection.create(tr.doc, pos));
}
