// one picture written two ways: a figure block, or an \includegraphics in the line
import type { Node as PMNode, Schema } from 'prosemirror-model';

export type ImageLayout = 'inText' | 'figure' | 'spanColumns' | 'sideBySide';

/** the picture a paragraph holds when it holds nothing else but spaces */
export function lonePicture(paragraph: PMNode): PMNode | null {
	if (paragraph.type.name !== 'paragraph') return null;
	let picture: PMNode | null = null;
	for (let i = 0; i < paragraph.childCount; i++) {
		const child = paragraph.child(i);
		if (child.type.name === 'inline_image' && !picture) picture = child;
		else if (!child.isText || child.text!.trim()) return null;
	}
	return picture;
}

function sizeOf(picture: PMNode): Record<string, unknown> {
	const { src, options, width, height, maxWidth } = picture.attrs;
	return { src, options, width, height, maxWidth };
}

/** a figure of the picture, its caption empty */
export function figureOf(schema: Schema, picture: PMNode, layout: ImageLayout): PMNode {
	if (picture.type.name === 'image') return picture;
	return schema.nodes.image.create({ ...sizeOf(picture), spanning: layout === 'spanColumns', numbered: true, showCaption: true });
}

/** the figure's picture in a paragraph of its own: its caption and label are not in the line */
export function inTextOf(schema: Schema, figure: PMNode): PMNode {
	return schema.nodes.paragraph.create(null, schema.nodes.inline_image.create(sizeOf(figure)));
}

/** a block that stands for one picture: a figure, a figure group, a paragraph holding one picture */
export function isPictureBlock(node: PMNode | null | undefined): boolean {
	return !!node && (node.type.name === 'image' || node.type.name === 'figure_group' || !!lonePicture(node));
}
