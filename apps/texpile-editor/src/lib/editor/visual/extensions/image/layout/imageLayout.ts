import { Fragment, type Node as PMNode, type Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { NodeSelection } from 'prosemirror-state';
import { inTextOf, lonePicture, type ImageLayout, type PictureForms } from './pictureForms';
import { latexPictureForms } from './latexPictureForms';
import { typstPictureForms } from './typstPictureForms';

export type { ImageLayout } from './pictureForms';

type Placed = { pos: number; node: PMNode };

function formsOf(schema: Schema): PictureForms | null {
	if (schema.nodes.figure_group) return latexPictureForms;
	return schema.nodes.typ_figure ? typstPictureForms : null;
}

/** the picture's layout, null for a picture the menu does not act on */
export function imageLayoutAt(state: EditorState, pos: number): ImageLayout | null {
	const forms = formsOf(state.schema);
	const node = state.doc.nodeAt(pos);
	if (!forms || !node) return null;
	if (node.type.name === 'inline_image' || forms.standsInText(node)) return 'inText';
	if (forms.groupAt(state, pos)) return 'sideBySide';
	if (!forms.isFigure(node)) return null;
	return forms.isSpanning(node) ? 'spanColumns' : 'figure';
}

function isPictureBlock(forms: PictureForms, node: PMNode | null | undefined): boolean {
	return !!node && (forms.isFigure(node) || forms.standsInText(node) || forms.isGroup(node) || !!lonePicture(node));
}

/** the block the picture at `pos` stands as: the figure, or the paragraph a picture in the line has to itself */
function blockOf(state: EditorState, pos: number): Placed | null {
	const $pos = state.doc.resolve(pos);
	const node = $pos.nodeAfter;
	if (node?.type.name !== 'inline_image') return node ? { pos, node } : null;
	return lonePicture($pos.parent) ? { pos: $pos.before(), node: $pos.parent } : null;
}

/** the picture or group right before or after the picture, the next one first */
function neighborOf(forms: PictureForms, state: EditorState, pos: number): Placed | null {
	const own = blockOf(state, pos);
	if (!own || forms.groupAt(state, pos)) return null;
	const $pos = state.doc.resolve(own.pos);
	const after = $pos.parent.maybeChild($pos.index() + 1);
	if (isPictureBlock(forms, after)) return { pos: own.pos + own.node.nodeSize, node: after! };
	const before = $pos.index() > 0 ? $pos.parent.child($pos.index() - 1) : null;
	if (isPictureBlock(forms, before)) return { pos: own.pos - before!.nodeSize, node: before! };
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
	const forms = formsOf(state.schema);
	const current = imageLayoutAt(state, pos);
	if (!forms || !current) return [];
	const layouts: ImageLayout[] = [];
	if (current === 'inText' || current === 'sideBySide' || takes(state, pos, 'paragraph')) layouts.push('inText');
	if (current !== 'inText' || takes(state, pos, 'image')) layouts.push('figure', ...(twoColumn ? (['spanColumns'] as const) : []));
	if (current === 'sideBySide' || neighborOf(forms, state, pos)) layouts.push('sideBySide');
	return layouts;
}

function standalone(forms: PictureForms, schema: Schema, image: PMNode, layout: ImageLayout): PMNode {
	return layout === 'inText' ? inTextOf(schema, image) : forms.figure(schema, image, layout === 'spanColumns');
}

/** the picture at `pos` selected whole: a paragraph made for it holds it */
function selectPicture(tr: Transaction, pos: number): Transaction {
	return tr.setSelection(NodeSelection.create(tr.doc, tr.doc.nodeAt(pos)?.type.name === 'paragraph' ? pos + 1 : pos));
}

function asFigure(forms: PictureForms, schema: Schema, block: PMNode): PMNode {
	const picture = lonePicture(block) ?? block;
	return forms.isFigure(picture) ? picture : forms.figure(schema, picture, false);
}

function join(forms: PictureForms, state: EditorState, pos: number): Transaction | null {
	const own = blockOf(state, pos);
	const near = neighborOf(forms, state, pos);
	if (!own || !near) return null;
	const { schema } = state;
	const image = asFigure(forms, schema, own.node);
	const before = near.pos < own.pos;
	const from = Math.min(own.pos, near.pos);
	const to = Math.max(own.pos + own.node.nodeSize, near.pos + near.node.nodeSize);
	let group: PMNode;
	if (forms.isGroup(near.node)) {
		const parts = forms.partsOf(near.node);
		const images = before ? [...parts.images, image] : [image, ...parts.images];
		group = forms.group(schema, { ...parts, images }, near.node);
	} else {
		const other = asFigure(forms, schema, near.node);
		const images = before ? [other, image] : [image, other];
		group = forms.group(schema, { images, caption: null, label: other.attrs.label ?? image.attrs.label }, null);
	}
	const tr = state.tr.replaceWith(from, to, group);
	return tr.setSelection(NodeSelection.create(tr.doc, from));
}

/** the image leaves its group: placed after it, and a group left with one picture turns back into a figure */
function leave(forms: PictureForms, state: EditorState, pos: number, image: PMNode, layout: ImageLayout): Transaction | null {
	const placed = forms.groupAt(state, pos);
	if (!placed) return null;
	const parts = forms.partsOf(placed.node);
	const rest = { ...parts, images: parts.images.filter((_image, i) => i !== placed.index) };
	const out = standalone(forms, state.schema, image, layout);
	const kept =
		rest.images.length === 1 ? forms.lastOf(state.schema, rest.images[0], placed.node, rest) : forms.group(state.schema, rest, placed.node);
	const tr = state.tr.replaceWith(placed.pos, placed.pos + placed.node.nodeSize, [kept, out]);
	return selectPicture(tr, placed.pos + kept.nodeSize);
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
function lift(forms: PictureForms, state: EditorState, pos: number, picture: PMNode, layout: ImageLayout): Transaction {
	const $pos = state.doc.resolve(pos);
	const paragraph = $pos.parent;
	function part(words: Fragment): PMNode | null {
		return words.size ? paragraph.type.create(paragraph.attrs, words) : null;
	}
	const before = part(trimmed(paragraph.content.cut(0, $pos.parentOffset), 'end'));
	const after = part(trimmed(paragraph.content.cut($pos.parentOffset + picture.nodeSize), 'start'));
	const figure = forms.figure(state.schema, picture, layout === 'spanColumns');
	const at = $pos.before() + (before?.nodeSize ?? 0);
	const tr = state.tr.replaceWith(
		$pos.before(),
		$pos.after(),
		[before, figure, after].filter((n): n is PMNode => !!n)
	);
	return tr.setSelection(NodeSelection.create(tr.doc, at));
}

export function imageLayoutChange(state: EditorState, pos: number, layout: ImageLayout): Transaction | null {
	const forms = formsOf(state.schema);
	const image = state.doc.nodeAt(pos);
	const current = imageLayoutAt(state, pos);
	if (!forms || !image || !current || layout === current) return null;
	if (layout === 'sideBySide') return join(forms, state, pos);
	if (image.type.name === 'inline_image') return lift(forms, state, pos, image, layout);
	if (current === 'sideBySide') return leave(forms, state, pos, image, layout);
	const tr = state.tr.replaceWith(pos, pos + image.nodeSize, standalone(forms, state.schema, image, layout));
	return selectPicture(tr, pos);
}
