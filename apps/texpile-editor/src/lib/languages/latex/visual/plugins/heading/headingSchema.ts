import type { NodeSpec } from 'prosemirror-model';

export function widenHeading(base: NodeSpec): NodeSpec {
	return {
		...base,
		// labelAt: where the source writes the \label, inside the braces at the 'start' or 'end' of the title or 'after'
		// them, labelGap bytes on. labelTail: more labels after it, as written
		attrs: {
			...base.attrs,
			command: { default: null },
			shortTitle: { default: null },
			label: { default: null },
			labelAt: { default: 'after' },
			labelGap: { default: '\n' },
			labelTail: { default: '' }
		},
		parseDOM: [
			{ tag: 'h1', attrs: { level: 1 } },
			{ tag: 'h2', attrs: { level: 2 } },
			{ tag: 'h3', attrs: { level: 3 } }
		]
	};
}
