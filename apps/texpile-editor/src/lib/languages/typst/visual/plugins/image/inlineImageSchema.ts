import type { NodeSpec } from 'prosemirror-model';

export const typInlineImageSpec: NodeSpec = {
	inline: true,
	group: 'inline',
	atom: true,
	draggable: true,
	attrs: {
		src: { default: null },
		// the image call's other arguments as written
		options: { default: null },
		crop: { default: null },
		// a resize in the editor, written back as a share of the column
		width: { default: null },
		height: { default: null },
		maxWidth: { default: null }
	},
	parseDOM: [
		{
			tag: 'img[data-inline-image]',
			priority: 60,
			getAttrs: (dom: HTMLElement) => ({ src: dom.getAttribute('src'), options: dom.getAttribute('data-options') || null })
		}
	],
	toDOM: (node) => ['img', { src: node.attrs.src, 'data-options': node.attrs.options ?? '', 'data-inline-image': '' }]
};
