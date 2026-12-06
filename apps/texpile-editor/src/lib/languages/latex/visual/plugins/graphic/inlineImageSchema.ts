import type { NodeSpec } from 'prosemirror-model';

export const inlineImageNodeSpec: NodeSpec = {
	inline: true,
	group: 'inline',
	atom: true,
	draggable: true,
	attrs: {
		src: { default: null },
		// the \includegraphics optional argument as written, '' without one
		options: { default: '' },
		// a resize in the editor, written back as width=<width/maxWidth>\textwidth
		width: { default: null },
		height: { default: null },
		maxWidth: { default: null },
		// the group around it as written, `{\centering ` and `\par}`
		before: { default: '' },
		after: { default: '' }
	},
	parseDOM: [
		{
			tag: 'img[data-inline-image]',
			priority: 60,
			getAttrs: (dom: HTMLElement) => ({ src: dom.getAttribute('src'), options: dom.getAttribute('data-options') ?? '' })
		}
	],
	toDOM: (node) => ['img', { src: node.attrs.src, 'data-options': node.attrs.options, 'data-inline-image': '' }]
};
