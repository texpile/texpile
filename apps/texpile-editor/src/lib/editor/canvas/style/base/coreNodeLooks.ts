// the core's node types: paragraph by its container, heading by level and language, blockquote, rule
import type { StyleLook } from '../../contracts/styleTypes';
import { LETTER_SPACING } from './rootLook';
import { MARKDOWN_BREAKPOINT, type BaseSettings, type ParagraphSpacing } from './baseTypes';

const PARAGRAPH: StyleLook = { fontSize: 'var(--text-base)', lineHeight: 'var(--text-base--line-height)' };
const FLOW_MARGIN = 'calc(var(--spacing) * 3)';

const PARAGRAPH_BY_SPACING: Readonly<Record<ParagraphSpacing, StyleLook>> = {
	flow: { ...PARAGRAPH, marginBottom: FLOW_MARGIN },
	body: { ...PARAGRAPH, marginBottom: FLOW_MARGIN },
	tight: PARAGRAPH,
	list: PARAGRAPH,
	// a cell takes its table's size, which a size switch around the table sets (gridLook)
	cell: { ...PARAGRAPH, fontSize: 'inherit' },
	abstract: { ...PARAGRAPH, lineHeight: 'var(--leading-relaxed)', margin: 'calc(var(--spacing) * 2) 0' }
};
export type ParagraphLead = 'hanging' | 'inline' | null;

const FIRST_IN_DOC = 'calc(var(--spacing) * 4)';
const paragraphLooks = new Map<string, StyleLook>();

/** firstInDoc: the document's first block takes a top margin; last: a body's last paragraph keeps no bottom margin;
 *  indent is the paragraph's own \indent or \noindent;
 *  lead: the first paragraph of a description item, whose term hangs out into the item's left padding, or the one
 *  after a Typst term's name, which runs on beside it */
export function paragraphLook(
	spacing: ParagraphSpacing,
	indent: string | null,
	firstInDoc: boolean,
	lead: ParagraphLead = null,
	last = false
): StyleLook {
	const key = `${spacing}|${indent}|${firstInDoc}|${lead}|${last && spacing === 'body'}`;
	let look = paragraphLooks.get(key);
	if (!look) {
		look = { ...PARAGRAPH_BY_SPACING[spacing] };
		if (indent === 'indent') look = { ...look, textIndent: '1.5em' };
		if (indent === 'noindent') look = { ...look, position: 'relative' };
		if (firstInDoc) look = { ...look, marginTop: FIRST_IN_DOC };
		if (last && spacing === 'body') look = { ...look, marginBottom: '0px' };
		if (lead === 'hanging') look = { ...look, textIndent: 'calc(var(--spacing) * -8)' };
		if (lead === 'inline') look = { ...look, display: 'inline' };
		paragraphLooks.set(key, look);
	}
	return look;
}

export const NOINDENT_LABEL_TAG = 'noindent-label';
const NOINDENT_LABEL_LOOK: StyleLook = {
	position: 'absolute',
	// on the first line's baseline
	top: 'calc(var(--text-base) * 0.33)',
	right: '100%',
	marginRight: '0.4em',
	color: 'var(--faint-text)',
	fontFamily: 'var(--font-mono)',
	fontSize: '0.7em',
	whiteSpace: 'nowrap',
	userSelect: 'none'
};
// three letters of it, \no: a label cut from the left would read "indent"
const NOINDENT_LABEL_NARROW: StyleLook = { ...NOINDENT_LABEL_LOOK, maxWidth: '1.8em', overflow: 'hidden' };

export function noindentLabelLook(gutterStacked: boolean): StyleLook {
	return gutterStacked ? NOINDENT_LABEL_NARROW : NOINDENT_LABEL_LOOK;
}

const PAPER_SIZES = [1.4, 1.2, 1.05, 1, 1, 1];
const MARKDOWN_SIZES = [
	['--text-4xl', '--text-3xl'],
	['--text-3xl', '--text-2xl'],
	['--text-2xl', '--text-xl'],
	['--text-xl', '--text-lg'],
	['--text-lg', '--text-base'],
	['--text-base', '--text-sm']
] as const;
const headingLooks = new Map<string, StyleLook>();

/** level 1 to 6; Markdown prints nowhere, so it keeps web sizes that drop a step below the window breakpoint */
export function headingLook(settings: BaseSettings, level: number, firstInDoc: boolean): StyleLook {
	const at = Math.min(6, Math.max(1, level)) - 1;
	const markdown = settings.language === 'markdown';
	const narrow = settings.viewportWidth < MARKDOWN_BREAKPOINT;
	const key = `${markdown ? (narrow ? 'narrow' : 'wide') : 'paper'}|${at}|${firstInDoc}`;
	let look = headingLooks.get(key);
	if (!look) {
		look = {
			fontFamily: 'var(--typo-heading--font-family)',
			letterSpacing: LETTER_SPACING,
			fontWeight: markdown && at >= 4 ? '500' : '600',
			lineHeight: '1.375',
			fontSize: markdown ? `var(${MARKDOWN_SIZES[at][narrow ? 1 : 0]})` : `calc(var(--text-base) * ${PAPER_SIZES[at]})`,
			marginTop: firstInDoc ? FIRST_IN_DOC : markdown ? '0px' : 'calc(var(--spacing) * 5)',
			marginBottom: 'calc(var(--spacing) * 2)'
		};
		headingLooks.set(key, look);
	}
	return look;
}

/** the heading's number, a generated part the heading view writes */
export function headingNumberLook(level: number): StyleLook {
	return {
		color: 'var(--muted-text)',
		fontWeight: level === 1 ? '700' : level >= 4 ? '500' : '600',
		marginRight: '0.5em',
		userSelect: 'none'
	};
}

export const QUOTE_INDENT = 'calc(var(--spacing) * 8)';

export const BLOCKQUOTE_LOOK: StyleLook = {
	position: 'relative',
	margin: `calc(var(--spacing) * 4) ${QUOTE_INDENT}`,
	fontStyle: 'normal',
	padding: '0px'
};

export const QUOTE_MARK_PX = 16;

/** in the middle of the first line */
export const QUOTE_MARK_LOOK: StyleLook = {
	position: 'absolute',
	left: 'calc(var(--spacing) * -7)',
	top: `calc((var(--text-base) * var(--text-base--line-height) - ${QUOTE_MARK_PX}px) / 2)`,
	color: 'var(--muted-text)'
};

export const RULE_LOOK: StyleLook = {
	padding: 'calc(var(--spacing) * 2) 0px',
	margin: 'calc(var(--spacing) * 4) 0px',
	cursor: 'default'
};

export const RULE_LINE_LOOK: StyleLook = { display: 'block', borderTop: '1px solid var(--color-surface-200-800)' };
