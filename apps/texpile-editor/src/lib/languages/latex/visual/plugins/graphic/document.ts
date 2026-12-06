import { buildIncludegraphics, inlineImageOf, type LatexDocumentPlugin } from '$lib/languages/latex/visual/core/document';
import { centeredGraphicOf } from './centeredGraphic';
import { inlineImageNodeSpec } from './inlineImageSchema';

export const graphicDocument: LatexDocumentPlugin = {
	import: { commands: { includegraphics: inlineImageOf }, groups: centeredGraphicOf },
	schema: ({ nodes, marks }) => ({ nodes: nodes.addToEnd('inline_image', inlineImageNodeSpec), marks }),
	save: { nodes: { inline_image: (node) => `${node.attrs.before}${buildIncludegraphics(node, '\\linewidth')}${node.attrs.after}` } }
};
