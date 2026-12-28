import { describe, expect, it } from 'vitest';
import { pdfLetters, sourceLetters, type PdfPiece } from '$lib/pdf-comments/match/letters';
import { placeInPdf, placeInSource } from '$lib/pdf-comments/match/places';
import { callReading } from '$lib/pdf-comments/source/drawingInput';
import { placeOnPages } from '$lib/pdf-comments/source/placeOnPages';

const SOURCE = String.raw`\documentclass{article}
\begin{document}
\section{Results}
The first run reached \textbf{high accuracy} on the small set, as \citet{lee2020} expected.

The second run reached high accuracy on the large set, where $x^2 + y$ stayed below the bound.
\end{document}`;

const LINES = [
	'1 Results',
	'The first run reached high accuracy on the small set, as Lee et al. (2020)',
	'expected.',
	'The second run reached high accuracy on the large set, where x2 + y stayed be-',
	'low the bound.',
	'1'
];

function printed(lines: string[]): PdfPiece[][] {
	return [lines.map((str, k) => ({ str, y: 700 - 12 * k }))];
}

/** what the source holds for the `nth` printing of `words` */
function sourceOf(source: string, lines: string[], words: string, nth = 0): string | null {
	const letters = { source: sourceLetters(source), pdf: pdfLetters(printed(lines)) };
	const wanted = words.toLowerCase().replace(/[^a-z0-9]/g, '');
	let from = letters.pdf.text.indexOf(wanted);
	for (let k = 0; k < nth; k++) from = letters.pdf.text.indexOf(wanted, from + 1);
	const range = placeInSource(letters, source, from, from + wanted.length, null, true);
	return range && source.slice(range.from, range.to);
}

it('a drawing read from its own file is one object, not words', () => {
	const source = String.raw`\begin{figure}\input{./art/ducks.tikz}\caption{Ducks}\end{figure}`;
	const call = callReading(source, 'paper/art/ducks.tikz')!;
	expect(source.slice(call.from, call.to)).toBe(String.raw`\input{./art/ducks.tikz}`);
	const pages = printed(['Ducks tikz']);
	expect(placeOnPages(source, sourceLetters(source), pdfLetters(pages), pages, call)).toMatchObject({
		stretches: [],
		object: { range: call }
	});
});

describe('words of a compiled PDF', () => {
	it('are found in the source by the words around them, across line breaks and markup', () => {
		expect(sourceOf(SOURCE, LINES, 'high accuracy on the small set')).toContain('high accuracy} on the small set');
		expect(sourceOf(SOURCE, LINES, 'run reached high accuracy', 1)).toBe('run reached high accuracy');
		expect(sourceOf(SOURCE, LINES, 'where x2 + y stayed below')).toBe('where $x^2 + y$ stayed below');
	});

	it('are not placed on other words once the source has changed', () => {
		const changed = SOURCE.replace('stayed below the bound', 'was never measured');
		expect(sourceOf(changed, LINES, 'stayed below the bound')).toBeNull();
	});

	it('are marked where the source range prints, and nowhere else', () => {
		const letters = { source: sourceLetters(SOURCE), pdf: pdfLetters(printed(LINES)) };
		const from = SOURCE.lastIndexOf('high accuracy');
		const marked = placeInPdf(letters, { from, to: from + 'high accuracy on the large set'.length });
		expect(marked.map((r) => letters.pdf.text.slice(r.from, r.to))).toEqual(['highaccuracyonthelargeset']);
	});
});
