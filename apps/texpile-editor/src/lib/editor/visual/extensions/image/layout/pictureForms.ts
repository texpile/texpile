// one picture written as a figure, a picture in the line or a panel side by side; each language says how its file writes them
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';

export type ImageLayout = 'inText' | 'figure' | 'spanColumns' | 'sideBySide';

/** a figure of pictures side by side, and the place of one of them in it */
export type PlacedGroup = { pos: number; node: PMNode; index: number };

export type GroupParts = { images: PMNode[]; caption: PMNode | null; label: unknown };

export type PictureForms = {
	/** a block picture the menu acts on as a figure */
	isFigure(node: PMNode): boolean;
	isSpanning(figure: PMNode): boolean;
	/** a block picture the file sets on a line of its own, as a picture in the line stands alone */
	standsInText(node: PMNode): boolean;
	/** the picture as a figure of its own: one in the line or in a group gets an empty caption */
	figure(schema: Schema, picture: PMNode, spanning: boolean): PMNode;
	isGroup(node: PMNode): boolean;
	groupAt(state: EditorState, pos: number): PlacedGroup | null;
	partsOf(group: PMNode): GroupParts;
	/** pictures side by side; a figure's own caption is kept where the language has one per picture */
	group(schema: Schema, parts: GroupParts, like: PMNode | null): PMNode;
	/** the figure a group left with one picture turns back into */
	lastOf(schema: Schema, image: PMNode, group: PMNode, parts: GroupParts): PMNode;
};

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

/** the picture's file and size, as attrs of `type` */
export function sizeOf(picture: PMNode, type: string): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	const known = picture.type.schema.nodes[type].spec.attrs ?? {};
	for (const key of ['src', 'options', 'crop', 'width', 'height', 'maxWidth'])
		if (key in known && key in picture.attrs) attrs[key] = picture.attrs[key];
	return attrs;
}

/** the figure's picture in a paragraph of its own: its caption and label are not in the line */
export function inTextOf(schema: Schema, figure: PMNode): PMNode {
	return schema.nodes.paragraph.create(null, schema.nodes.inline_image.create(sizeOf(figure, 'inline_image')));
}
