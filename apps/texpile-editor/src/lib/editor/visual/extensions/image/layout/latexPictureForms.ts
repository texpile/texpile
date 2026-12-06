// a LaTeX picture: a figure environment, figure* across the columns, subfigures in one figure
import type { Node as PMNode, Schema } from 'prosemirror-model';
import { sizeOf, type GroupParts, type PictureForms } from './pictureForms';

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

function panel(image: PMNode): PMNode {
	const attrs = { ...image.attrs, figureTemplate: null, spanning: false, numbered: false, options: 'width=\\linewidth' };
	return image.type.create({ ...attrs, showCaption: image.content.size > 0 }, image.content, image.marks);
}

export const latexPictureForms: PictureForms = {
	isFigure: (node) => node.type.name === 'image',
	isSpanning: (figure) => !!figure.attrs.spanning,
	standsInText: () => false,
	figure(schema: Schema, picture: PMNode, spanning: boolean) {
		if (picture.type.name === 'inline_image')
			return schema.nodes.image.create({ ...sizeOf(picture, 'image'), spanning, numbered: true, showCaption: true });
		const attrs = { ...picture.attrs, figureTemplate: null, spanning };
		return picture.type.create({ ...attrs, showCaption: true, numbered: true }, picture.content, picture.marks);
	},
	isGroup: (node) => node.type.name === 'figure_group',
	groupAt(state, pos) {
		const $pos = state.doc.resolve(pos);
		return $pos.parent.type.name === 'figure_group' ? { pos: $pos.before(), node: $pos.parent, index: $pos.index() } : null;
	},
	partsOf(group) {
		const images: PMNode[] = [];
		let caption: PMNode | null = null;
		group.forEach((child) => (child.type.name === 'image' ? images.push(child) : (caption = child)));
		return { images, caption, label: group.attrs.label };
	},
	// each picture keeps its caption as its own (a) and (b), and a new figure's caption starts empty
	group(schema: Schema, { images, caption, label }: GroupParts) {
		return schema.nodes.figure_group.create({ figureTemplate: panelTemplate(images), label: label ?? null }, [
			...images.map(panel),
			caption ?? schema.nodes.figure_caption.create()
		]);
	},
	lastOf(_schema, last, group, { caption }) {
		const words = last.content.size ? last.content : (caption?.content ?? last.content);
		return last.type.create(
			{ ...last.attrs, options: null, numbered: true, showCaption: true, label: group.attrs.label ?? last.attrs.label },
			words,
			last.marks
		);
	}
};
