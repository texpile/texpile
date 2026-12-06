import { Fragment, type Node as PMNode, type Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { NodeSelection } from 'prosemirror-state';
import { figureOf, inTextOf, isPictureBlock, lonePicture, type ImageLayout } from './pictureForms';

export type { ImageLayout } from './pictureForms';

type Placed = { pos: number; node: PMNode };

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
	if (node?.type.name === 'inline_image') return 'inText';
	if ($pos.parent.type.name === 'figure_group') return 'sideBySide';
	return node?.attrs.spanning ? 'spanColumns' : 'figure';
}

/** the block the picture at `pos` stands as: the figure, or the paragraph a picture in the line has to itself */
function blockOf(state: EditorState, pos: number): Placed | null {
	const $pos = state.doc.resolve(pos);
	const node = $pos.nodeAfter;
	if (node?.type.name !== 'inline_image') return node ? { pos, node } : null;
	return lonePicture($pos.parent) ? { pos: $pos.before(), node: $pos.parent } : null;
}

/** the picture or figure group right before or after the picture, the next one first */
function neighborOf(state: EditorState, pos: number): Placed | null {
	const own = blockOf(state, pos);
	if (!own) return null;
	const $pos = state.doc.resolve(own.pos);
	if ($pos.parent.type.name === 'figure_group') return null;
	const after = $pos.parent.maybeChild($pos.index() + 1);
	if (isPictureBlock(after)) return { pos: own.pos + own.node.nodeSize, node: after! };
	const before = $pos.index() > 0 ? $pos.parent.child($pos.index() - 1) : null;
	if (isPictureBlock(before)) return { pos: own.pos - before!.nodeSize, node: before! };
	return null;
}

/** whether the place of the picture's line or figure takes a block of `type` */
function takes(state: EditorState, pos: number, type: string): boolean {
	const $pos = state.doc.resolve(pos);
	const inLine = $pos.nodeAfter?.type.name === 'inline_image';
	const $block = inLine ? state.doc.resolve($pos.before()) : $pos;
	return $block.parent.canReplaceWith($block.index(), $block.index() + 1, state.schema.nodes[type]);
}

export function imageLayoutsOffered(state: EditorState, pos: number, twoColumn: boolean): ImageLayout[] {
	const current = imageLayoutAt(state, pos);
	const layouts: ImageLayout[] = [];
	if (current === 'inText' || current === 'sideBySide' || takes(state, pos, 'paragraph')) layouts.push('inText');
	if (current !== 'inText' || takes(state, pos, 'image')) layouts.push('figure', ...(twoColumn ? (['spanColumns'] as const) : []));
	if (current === 'sideBySide' || neighborOf(state, pos)) layouts.push('sideBySide');
	return layouts;
}

function standalone(schema: Schema, image: PMNode, layout: ImageLayout): PMNode {
	if (layout === 'inText') return inTextOf(schema, image);
	const attrs = { ...image.attrs, figureTemplate: null, spanning: layout === 'spanColumns' };
	return image.type.create({ ...attrs, showCaption: true, numbered: true }, image.content, image.marks);
}

/** the picture at `pos` selected whole: a paragraph made for it holds it */
function selectPicture(tr: Transaction, pos: number): Transaction {
	return tr.setSelection(NodeSelection.create(tr.doc, tr.doc.nodeAt(pos)?.type.name === 'paragraph' ? pos + 1 : pos));
}

function panel(image: PMNode): PMNode {
	return image.type.create(
		{
			...image.attrs,
			figureTemplate: null,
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

function asFigure(schema: Schema, block: PMNode): PMNode {
	return figureOf(schema, lonePicture(block) ?? block, 'figure');
}

function join(state: EditorState, pos: number): Transaction | null {
	const own = blockOf(state, pos);
	const near = neighborOf(state, pos);
	if (!own || !near) return null;
	const { schema } = state;
	const image = asFigure(schema, own.node);
	const before = near.pos < own.pos;
	const from = Math.min(own.pos, near.pos);
	const to = Math.max(own.pos + own.node.nodeSize, near.pos + near.node.nodeSize);
	let group: PMNode;
	if (near.node.type.name === 'figure_group') {
		const images: PMNode[] = [];
		let caption: PMNode | null = null;
		near.node.forEach((child) => (child.type.name === 'image' ? images.push(child) : (caption = child)));
		group = groupOf(schema, before ? [...images, image] : [image, ...images], caption, near.node.attrs.label);
	} else {
		// each picture keeps its caption as its own (a) and (b), and the figure's caption starts empty
		const other = asFigure(schema, near.node);
		group = groupOf(schema, before ? [other, image] : [image, other], null, other.attrs.label ?? image.attrs.label);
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
	const out = standalone(state.schema, image, layout);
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
	return selectPicture(tr, groupPos + kept.nodeSize);
}

/** the words without the space that stood between them and the picture */
function trimmed(words: Fragment, side: 'start' | 'end'): Fragment {
	const edge = side === 'start' ? words.firstChild : words.lastChild;
	if (!edge?.isText) return words;
	const text = side === 'start' ? edge.text!.trimStart() : edge.text!.trimEnd();
	const kept = text ? [edge.type.schema.text(text, edge.marks)] : [];
	const rest: PMNode[] = [];
	words.forEach((child, _offset, i) => void ((side === 'start' ? i > 0 : i < words.childCount - 1) && rest.push(child)));
	return Fragment.fromArray(side === 'start' ? [...kept, ...rest] : [...rest, ...kept]);
}

/** the picture in the line becomes a figure where it stands, its paragraph's words before and after it kept apart */
function lift(state: EditorState, pos: number, picture: PMNode, layout: ImageLayout): Transaction {
	const $pos = state.doc.resolve(pos);
	const paragraph = $pos.parent;
	function part(words: Fragment): PMNode | null {
		return words.size ? paragraph.type.create(paragraph.attrs, words) : null;
	}
	const before = part(trimmed(paragraph.content.cut(0, $pos.parentOffset), 'end'));
	const after = part(trimmed(paragraph.content.cut($pos.parentOffset + picture.nodeSize), 'start'));
	const figure = figureOf(state.schema, picture, layout);
	const at = $pos.before() + (before?.nodeSize ?? 0);
	const tr = state.tr.replaceWith(
		$pos.before(),
		$pos.after(),
		[before, figure, after].filter((n): n is PMNode => !!n)
	);
	return tr.setSelection(NodeSelection.create(tr.doc, at));
}

export function imageLayoutChange(state: EditorState, pos: number, layout: ImageLayout): Transaction | null {
	const image = state.doc.nodeAt(pos);
	if (!image || layout === imageLayoutAt(state, pos)) return null;
	if (layout === 'sideBySide') return join(state, pos);
	if (image.type.name === 'inline_image') return lift(state, pos, image, layout);
	if (state.doc.resolve(pos).parent.type.name === 'figure_group') return leave(state, pos, image, layout);
	const tr = state.tr.replaceWith(pos, pos + image.nodeSize, standalone(state.schema, image, layout));
	return selectPicture(tr, pos);
}
