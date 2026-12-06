import {
	argText,
	createDefaultContext,
	firstBraced,
	hasStar,
	optionalArg,
	type ImportCall,
	type LatexCommandImport,
	sliceSpans,
	spansOf,
	type PmNode,
	type TreeImport
} from '$lib/languages/latex/visual/core/document';

function headingOf(im: TreeImport, call: ImportCall, level: number, command: string | null = null): PmNode[] {
	const arg = firstBraced(call);
	const content = arg?.body ? im.core.inline(arg.body, createDefaultContext()) : [];
	const short = optionalArg(call);
	const attrs = { level, numbered: !hasStar(call), command, shortTitle: short ? argText(im.src, short) : null };
	const titled = titleLabel(im, content);
	return [im.core.node('heading', { ...attrs, ...titled.attrs }, titled.content)];
}

// a \label opening or ending the title is the heading's, as one after it is
function titleLabel(im: TreeImport, content: PmNode[]): { attrs: Record<string, unknown>; content: PmNode[] } {
	const last = content.at(-1);
	if (last?.type.name === 'label') return { attrs: { label: last.attrs.name, labelAt: 'end' }, content: content.slice(0, -1) };
	if (content[0]?.type.name !== 'label') return { attrs: {}, content };
	const [label, first, ...others] = content;
	const lead = first?.isText ? /^\s*/.exec(first.text!)![0] : '';
	const attrs = { label: label.attrs.name, labelAt: 'start', labelGap: lead };
	if (!lead) return { attrs, content: content.slice(1) };
	const marks = first.marks.map((mark) => ({ type: mark.type.name, attrs: mark.attrs }));
	const spans = sliceSpans(first.text!, spansOf(first), lead.length, first.text!.length);
	const trimmed = im.core.text(first.text!.slice(lead.length), marks, spans);
	return { attrs, content: trimmed ? [trimmed, ...others] : others };
}

function heading(level: number, command: string | null = null): LatexCommandImport {
	return (im, call) => headingOf(im, call, level, command);
}

export const HEADING_COMMANDS: Record<string, LatexCommandImport> = {
	section: heading(1),
	subsection: heading(2),
	subsubsection: heading(3),
	paragraph: heading(4),
	subparagraph: heading(5),
	chapter: heading(1, 'chapter'),
	part: heading(1, 'part')
};
