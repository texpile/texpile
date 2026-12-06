import type { Node } from 'prosemirror-model';
import type { Ctx, LatexSaveCore } from '$lib/languages/latex/visual/core/document';

const HEADING_CMD: Record<number, string> = {
	1: '\\section',
	2: '\\subsection',
	3: '\\subsubsection',
	4: '\\paragraph',
	5: '\\subparagraph'
};

export function headingLatex(node: Node, _ctx: Ctx, core: LatexSaveCore): string {
	if (node.childCount === 0) return '';
	// a heading's text is a moving argument: a \footnote joined in from a paragraph stops the compile unless protected
	const text = core.children(node, false).replace(/(?<!\\protect\s*)\\footnote(?![a-zA-Z@])/g, '\\protect\\footnote');
	const cmd =
		typeof node.attrs.command === 'string' && node.attrs.command
			? `\\${node.attrs.command}`
			: (HEADING_CMD[Number(node.attrs.level ?? 1)] ?? '\\section');
	const star = node.attrs.numbered === false ? '*' : '';
	// a `]` in the short title needs the argument braced
	const shortTitle = typeof node.attrs.shortTitle === 'string' ? node.attrs.shortTitle : '';
	const short = shortTitle ? `[${shortTitle.includes(']') ? `{${shortTitle}}` : shortTitle}]` : '';
	const label = typeof node.attrs.label === 'string' && node.attrs.label ? `\\label{${node.attrs.label}}` : '';
	const at = label ? node.attrs.labelAt : null;
	const title = at === 'start' ? label + String(node.attrs.labelGap ?? '') + text : at === 'end' ? text + label : text;
	const after = at === 'after' ? String(node.attrs.labelGap ?? '\n') + label : '';
	return `${cmd}${star}${short}{${title}}${after}${String(node.attrs.labelTail ?? '')}\n`;
}
