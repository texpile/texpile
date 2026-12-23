// What the two sides of a match have in common: letters and digits alone. Ligatures, line-break hyphens, quotes and
// spaces differ between a PDF and its source; these do not
import type { Tree } from '@lezer/common';
import { maskTex } from '$lib/editor/spellcheck/texMask';

const LETTER = /[\p{L}\p{N}]/u;

/** the letters `char` stands for: a ligature for two, an accented letter for the bare one */
export function lettersOf(char: string): string {
	if (char >= 'a' && char <= 'z') return char;
	let out = '';
	for (const c of char.normalize('NFKD').toLowerCase()) if (LETTER.test(c)) out += c;
	return out;
}

export type SourceLetters = {
	text: string;
	/** each letter's offset in the source, and the source's length after the last */
	at: Int32Array;
	/** the most letters the PDF may print between letter i - 1 and letter i, for the markup standing there */
	gap: Uint16Array;
	/** the source's markup, sorted: what a gap stands for */
	markup: [from: number, to: number][];
};

// \looseness=-1, \parskip=2pt plus 1pt: a value TeX reads and never prints
const ASSIGNMENT = /\\[A-Za-z@]+\s*=\s*-?[\d.]+\s*(?:[a-z]{2}\b(?:\s*(?:plus|minus)\s*[\d.]+\s*[a-z]{2,4}\b)*)?/g;
const SILENT = /[{}~&\s]/g;
const MOST_IN_GAP = 600;

/** a formula, a citation or a macro prints letters the source does not spell out; more for longer markup */
function printedBy(markup: string): number {
	const { length } = markup.replace(SILENT, '');
	return length ? Math.min(MOST_IN_GAP, 30 + 4 * length) : 0;
}

export function sourceLetters(source: string, tree?: Tree): SourceLetters {
	const { text, spans } = maskTex(source, tree, 'printed');
	let prose = text;
	for (const m of source.matchAll(ASSIGNMENT)) {
		// inside a formula or a comment it is masked already
		if (prose.slice(m.index, m.index + m[0].length).trim())
			prose = prose.slice(0, m.index) + ' '.repeat(m[0].length) + prose.slice(m.index + m[0].length);
	}
	const chars: string[] = [];
	const at: number[] = [];
	const gap: number[] = [];
	const markup: [number, number][] = [];
	let next = 0;
	let open = 0;
	function passMarkup(upTo: number): void {
		for (; next < spans.length && spans[next][0] < upTo; next++) {
			const [from, to] = spans[next];
			const printed = source[from] === '%' ? 0 : printedBy(source.slice(from, to));
			if (!printed) continue;
			open = Math.min(MOST_IN_GAP, open + printed);
			markup.push([from, to]);
		}
	}
	for (let i = 0; i < prose.length; i++) {
		if (prose[i] === ' ' || prose[i] === '\n') continue;
		const surrogate = prose.codePointAt(i)! > 0xffff;
		const letters = lettersOf(surrogate ? prose.slice(i, i + 2) : prose[i]);
		if (letters) passMarkup(i);
		for (const c of letters) {
			chars.push(c);
			at.push(i);
			gap.push(open);
			open = 0;
		}
		if (surrogate) i++;
	}
	passMarkup(source.length);
	at.push(source.length);
	gap.push(open);
	return { text: chars.join(''), at: Int32Array.from(at), gap: Uint16Array.from(gap), markup };
}

/** one piece of text on a PDF page, as pdf.js reads it; `y` in points from the page's bottom */
export type PdfPiece = { str: string; y: number };

export type PdfLetters = {
	text: string;
	/** each letter's page, counted from 0, its piece on that page and the character in the piece */
	page: Uint16Array;
	piece: Uint32Array;
	char: Uint32Array;
	/** letters the text may jump at: the start of a page, a column, or what a page prints out of the text's order */
	breaks: number[];
	pageStarts: number[];
};

const COLUMN_JUMP = 60;

export function pdfLetters(pages: PdfPiece[][]): PdfLetters {
	const chars: string[] = [];
	const page: number[] = [];
	const piece: number[] = [];
	const char: number[] = [];
	const breaks: number[] = [];
	const pageStarts: number[] = [];
	pages.forEach((pieces, p) => {
		pageStarts.push(chars.length);
		if (chars.length) breaks.push(chars.length);
		let y = -Infinity;
		pieces.forEach(({ str, y: at }, n) => {
			const start = chars.length;
			for (let i = 0; i < str.length; i++) {
				const surrogate = str.codePointAt(i)! > 0xffff;
				for (const c of lettersOf(surrogate ? str.slice(i, i + 2) : str[i])) {
					chars.push(c);
					page.push(p);
					piece.push(n);
					char.push(i);
				}
				if (surrogate) i++;
			}
			if (chars.length === start) return;
			if (at > y + COLUMN_JUMP && start > pageStarts[p]) breaks.push(start);
			y = at;
		});
	});
	return {
		text: chars.join(''),
		page: Uint16Array.from(page),
		piece: Uint32Array.from(piece),
		char: Uint32Array.from(char),
		breaks,
		pageStarts
	};
}

/** the first index of sorted `list` holding `value` or more */
export function lowerBound(list: ArrayLike<number>, value: number): number {
	let lo = 0;
	let hi = list.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (list[mid] < value) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}
