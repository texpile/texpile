import type { SyntaxNode } from '@lezer/common';
import {
	CROP_CALL,
	stringCaption,
	updateImageNode,
	type SchemaImageSettings,
	type TypstImport,
	type TypstDocumentPlugin
} from '$lib/languages/typst/visual/core/document';
import { imageCode, imageFigureCode, imageFigureSeg, labelledImageSeg } from './import/imageImport';
import { imageSave } from './imageSave';
import { boxedPictureCall, lonePictureSeg } from './import/inlineImageImport';
import { typInlineImageSpec } from './inlineImageSchema';
import { inlineImageSource } from './inlineImageSpelling';
import { readImage } from './imageCall';

// built by hand because the imageplugin.svelte settings creators pull in the DOM, and the image node must stay a block
// figure. numbered stays true (typst figures number themselves), unlike markdown's false
const schemaImageSettings: SchemaImageSettings = {
	hasTitle: true,
	isBlock: true,
	// typFigure: the #figure's arguments as the file wrote them (see figureArgs.ts); typIndent as a typ_env's
	extraAttributes: { width: null, height: null, maxWidth: null, typGap: null, labelGap: null, typFigure: null, typIndent: null }
};

function pictureSeg(im: TypstImport, kids: SyntaxNode[], i: number) {
	return lonePictureSeg(im, kids, i) ?? labelledImageSeg(im, kids, i);
}

export const imageDocument: TypstDocumentPlugin = {
	import: {
		calls: {
			blocks: { image: pictureSeg, [CROP_CALL]: pictureSeg, figure: imageFigureSeg },
			inline: { box: boxedPictureCall },
			code: { image: imageCode, [CROP_CALL]: imageCode, figure: imageFigureCode }
		},
		chips: (source) => readImage(source.trim()) !== null
	},
	schema: ({ nodes, marks }) => ({
		nodes: updateImageNode(nodes, schemaImageSettings).addToEnd('inline_image', typInlineImageSpec),
		marks
	}),
	save: {
		nodes: { image: imageSave },
		inline: {
			inline_image: (node, run) => ({
				content: run.shadowed(node, inlineImageSource(node, run.parent)),
				marks: run.marks(node.marks),
				kind: 'other'
			})
		},
		wholeRun: (node) => node.type.name === 'image' && node.childCount === 0,
		stringBody: (node) => node.type.name === 'image' && stringCaption(node)
	}
};
