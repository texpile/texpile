// a Typst picture: #figure(image(..)), placed across the columns with scope "parent", pictures side by side as a grid in one figure
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { CallArgs, CallItem } from '$lib/languages/typst/visual/convert/reading/callArgs';
import { sizeOf, type GroupParts, type PictureForms } from './pictureForms';

const SPAN_ITEMS: CallItem[] = [
	{ gap: ', ', role: 'arg', text: 'placement: auto' },
	{ gap: ', ', role: 'arg', text: 'scope: "parent"' }
];
const GRID_GAP = ', ';

// caption last, after the arguments spanning adds
const NEW_FIGURE: CallItem[] = [
	{ gap: '', role: 'body', text: '' },
	{ gap: ', ', role: 'caption', text: 'caption: ', string: false }
];
const PANEL_DROPS = {
	label: null,
	labelGap: null,
	typFigure: null,
	typGap: null,
	typIndent: null,
	width: null,
	height: null,
	maxWidth: null
};

function isSpanItem(item: CallItem): boolean {
	return item.role === 'arg' && (/^scope\s*:\s*"parent"$/.test(item.text) || /^placement\s*:\s*auto$/.test(item.text));
}

function argsOf(value: unknown): CallArgs | null {
	return value && typeof value === 'object' && Array.isArray((value as CallArgs).items) ? (value as CallArgs) : null;
}

/** the figure's arguments placed across the columns or back in one: the two arguments spanning adds */
function spanned(value: unknown, spanning: boolean): CallArgs | null {
	const given = argsOf(value);
	if (!given && !spanning) return null;
	const items = (given?.items ?? NEW_FIGURE).filter((item) => !isSpanItem(item));
	if (!spanning) return { ...given!, items };
	const body = items.findIndex((item) => item.role === 'body');
	return { tail: '', ...given, items: [...items.slice(0, body + 1), ...SPAN_ITEMS, ...items.slice(body + 1)] };
}

function panel(image: PMNode): PMNode {
	return image.type.create({ ...image.attrs, ...PANEL_DROPS, numbered: false, showCaption: false });
}

function columnsArgs(args: string, count: number): string {
	const columns = /columns\s*:\s*(?:\([^)]*\)|[^,]+)/;
	return columns.test(args) ? args.replace(columns, `columns: ${count}`) : `columns: ${count}, ${args}`;
}

function captionOf(schema: Schema, parts: GroupParts): PMNode {
	const worded = parts.images.find((image) => image.content.size > 0);
	return parts.caption ?? schema.nodes.typ_figure_caption.create(null, worded?.content);
}

function isPanelCell(cell: PMNode): boolean {
	return cell.childCount === 1 && cell.child(0).type.name === 'image';
}

export const typstPictureForms: PictureForms = {
	isFigure: (node) => node.type.name === 'image' && (node.attrs.numbered || node.attrs.showCaption || !!node.attrs.typFigure),
	// `#image(..) <label>`: a picture typst can only label as a block; Figure carries the label over
	standsInText: (node) =>
		node.type.name === 'image' && !!node.attrs.label && !node.attrs.numbered && !node.attrs.showCaption && !node.attrs.typFigure,
	isSpanning: (figure) => !!argsOf(figure.attrs.typFigure)?.items.some((item) => isSpanItem(item) && item.text.startsWith('scope')),
	figure(schema: Schema, picture: PMNode, spanning: boolean) {
		const typFigure = spanned(picture.type.name === 'image' ? picture.attrs.typFigure : null, spanning);
		if (picture.type.name === 'inline_image')
			return schema.nodes.image.create({ ...sizeOf(picture, 'image'), numbered: true, showCaption: true, typFigure });
		return picture.type.create({ ...picture.attrs, numbered: true, showCaption: true, typFigure }, picture.content, picture.marks);
	},
	isGroup(node) {
		const grid = node.firstChild;
		if (node.type.name !== 'typ_figure' || !node.attrs.code || grid?.type.name !== 'typ_grid') return false;
		let panels = true;
		grid.forEach((cell) => void (panels &&= isPanelCell(cell)));
		return panels && node.childCount <= 2;
	},
	groupAt(state, pos) {
		const $pos = state.doc.resolve(pos);
		const depth = $pos.depth;
		if (depth < 3 || $pos.parent.type.name !== 'typ_grid_cell') return null;
		const figure = $pos.node(depth - 2);
		return this.isGroup(figure) ? { pos: $pos.before(depth - 2), node: figure, index: $pos.index(depth - 1) } : null;
	},
	partsOf(group) {
		const images: PMNode[] = [];
		group.firstChild!.forEach((cell) => images.push(cell.child(0)));
		const caption = group.childCount > 1 ? group.child(1) : null;
		return { images, caption, label: group.attrs.label };
	},
	// typst has no panel captions: the figure takes the first caption written
	group(schema: Schema, parts: GroupParts, like: PMNode | null) {
		const grid = like?.firstChild;
		const gap = grid && grid.childCount > 1 ? grid.child(1).attrs.gap : null;
		const cells = parts.images.map((image, i) =>
			schema.nodes.typ_grid_cell.create({ code: true, gap: i > 0 ? (gap ?? GRID_GAP) : null }, panel(image))
		);
		const args = columnsArgs(String(grid?.attrs.args ?? 'gutter: 1em, '), parts.images.length);
		const gridNode = schema.nodes.typ_grid.create({ ...grid?.attrs, args }, cells);
		const attrs = { ...like?.attrs, code: true, label: parts.label ?? null };
		return schema.nodes.typ_figure.create(attrs, [gridNode, captionOf(schema, parts)]);
	},
	lastOf(_schema, last, group, parts) {
		const { typFigure, label, labelGap, typGap, typIndent } = group.attrs;
		const attrs = { ...last.attrs, numbered: true, showCaption: true, typFigure, label, labelGap, typGap, typIndent };
		return last.type.create(attrs, parts.caption?.content ?? null, last.marks);
	}
};
