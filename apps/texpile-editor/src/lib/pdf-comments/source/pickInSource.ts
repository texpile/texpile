// What a comment made on the PDF stands on in the source
import { latexTreeOf } from '$lib/languages/latex/syntax/latexTrees';
import { lowerBound, pdfLetters, type PdfLetters, type PdfPiece, type SourceLetters } from '../match/letters';
import { placeInSource, type Range } from '../match/places';
import { blockAt, withoutSilentEnds } from './sourceBlocks';
import { inSameFloat, objectsIn } from './sourceObjects';

/** a character of a page's text: page and piece counted from 0 */
export type PdfSpot = { page: number; piece: number; char: number };

export type Pick = {
	text: string;
	/** the pages around the words, and the number of the first */
	pages: PdfPiece[][];
	firstPage: number;
	/** the words, or null for what stands at `line` */
	words: { from: PdfSpot; to: PdfSpot } | null;
	/** the source line SyncTeX names, from 1; null when the file changed after the PDF was made */
	line: number | null;
	/** the whole paragraph, table or formula rather than the words alone */
	whole: boolean;
};

/** the first letter at `spot` or after it */
export function letterAt(pdf: PdfLetters, spot: PdfSpot): number {
	let lo = 0;
	let hi = pdf.text.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		const before = pdf.page[mid] - spot.page || pdf.piece[mid] - spot.piece || pdf.char[mid] - spot.char;
		if (before < 0) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

function lineStart(text: string, line: number): number {
	let at = 0;
	for (let n = 1; n < line; n++) {
		const next = text.indexOf('\n', at);
		if (next < 0) return at;
		at = next + 1;
	}
	return at;
}

/** the range of the source a comment stands on, or null when the words are not in it */
export function pickInSource(pick: Pick, source: SourceLetters): Range | null {
	const { text, line } = pick;
	const near = line === null ? null : lineStart(text, line);
	const tree = latexTreeOf(text);

	function wordsRange(sure: boolean): Range | null {
		if (!pick.words) return null;
		const pdf = pdfLetters(pick.pages);
		const { from, to } = pick.words;
		const first = letterAt(pdf, { ...from, page: from.page - pick.firstPage });
		const last = letterAt(pdf, { ...to, page: to.page - pick.firstPage });
		if (last <= first) return null;
		const range = placeInSource({ source, pdf }, text, first, last, near, sure);
		if (!range) return null;
		const a = lowerBound(source.at, range.from);
		const b = lowerBound(source.at, range.to);
		// a formula in a file that changed: which one it was cannot be told
		if (a === b && near === null) return null;
		const letters = b > a ? { from: source.at[a], to: Math.min(range.to, source.at[b - 1] + 1) } : null;
		return withoutSilentEnds(text, tree, range, letters, near);
	}

	/** the picture a word on the PDF is a label of */
	function labeled(): Range | null {
		if (near === null) return null;
		const end = text.indexOf('\n', near);
		return objectsIn(text, tree, near, end < 0 ? text.length : end)[0] ?? null;
	}

	const sure = wordsRange(true);
	const picture = sure ? null : labeled();
	if (picture) return picture;
	const words = sure ?? (near === null ? null : wordsRange(false));
	if (!pick.whole) return words ?? (near === null ? null : filled(blockAt(text, tree, near, true)));
	// words nothing around them vouches for say which part of the float at the line was meant, a short caption say
	const at = sure || (words && inSameFloat(text, tree, words.from, near!)) ? words!.from : near;
	return at === null ? null : filled(blockAt(text, tree, at, at !== words?.from));
}

function filled(range: Range): Range | null {
	return range.to > range.from ? range : null;
}
