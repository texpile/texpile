import { buildIncludegraphics, inlineImageOf, type LatexDocumentPlugin } from '$lib/languages/latex/visual/core/document';
import { inlineImageNodeSpec } from './inlineImageSchema';

export const graphicDocument: LatexDocumentPlugin = {
	import: { commands: { includegraphics: inlineImageOf } },
	schema: ({ nodes, marks }) => ({ nodes: nodes.addToEnd('inline_image', inlineImageNodeSpec), marks }),
	save: { nodes: { inline_image: (node) => buildIncludegraphics(node, '\\linewidth') } }
};
