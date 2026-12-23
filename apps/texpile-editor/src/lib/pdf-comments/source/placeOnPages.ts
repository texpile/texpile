// Where a stretch of the source stands on the PDF's pages
import { lettersOf, lowerBound, type PdfLetters, type PdfPiece, type SourceLetters } from '../match/letters';
import { placeInPdf, type Range } from '../match/places';
import { latexTreeOf } from '$lib/languages/latex/syntax/latexTrees';
import { objectsIn, pictureTurn, type SourceObject } from './sourceObjects';
import type { PdfSpot } from './pickInSource';

/** a run of a page's text, `to` after its last character */
export type PageStretch = { from: PdfSpot; to: PdfSpot };

function isPunctuation(char: string | undefined): boolean {
	return !!char && !!char.trim() && !lettersOf(char);
}

/** the closing dot or bracket goes with the word when the source range takes it too */
function punctuationAfter(text: string, source: SourceLetters, range: Range, piece: string, char: number): number {
	const last = lowerBound(source.at, range.to) - 1;
	if (last < 0 || !isPunctuation(text[source.at[last] + 1]) || source.at[last] + 1 >= range.to) return char;
	let end = char;
	while (isPunctuation(piece[end])) end++;
	return end;
}

/** `object`: a picture or a drawing, which has no words of its own to find; SyncTeX knows its box */
export type PlaceOnPages = { stretches: PageStretch[]; object: SourceObject | null };

export function placeOnPages(text: string, source: SourceLetters, pdf: PdfLetters, pages: PdfPiece[][], range: Range): PlaceOnPages {
	const wordless = lowerBound(source.at, range.from) === lowerBound(source.at, range.to);
	const tree = latexTreeOf(text);
	const [object] = wordless ? objectsIn(text, tree, range.from, range.to) : [];
	if (object) return { stretches: [], object: { range: object, picture: pictureTurn(text, tree, object.from) } };
	return { stretches: stretchesOf(text, source, pdf, pages, range), object: null };
}

function stretchesOf(text: string, source: SourceLetters, pdf: PdfLetters, pages: PdfPiece[][], range: Range): PageStretch[] {
	const found = placeInPdf({ source, pdf }, range);
	const out: PageStretch[] = [];
	found.forEach((stretch, k) => {
		for (let from = stretch.from; from < stretch.to;) {
			const page = pdf.page[from];
			const to = Math.min(stretch.to, pdf.pageStarts[page + 1] ?? pdf.text.length);
			const last = to - 1;
			const piece = pdf.piece[last];
			let char = pdf.char[last] + 1;
			if (k === found.length - 1 && to === stretch.to) char = punctuationAfter(text, source, range, pages[page][piece].str, char);
			out.push({ from: { page, piece: pdf.piece[from], char: pdf.char[from] }, to: { page, piece, char } });
			from = to;
		}
	});
	return out;
}
