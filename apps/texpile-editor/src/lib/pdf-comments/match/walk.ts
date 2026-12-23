// Reads a source's letters and a PDF's side by side from a place they share, as far as they agree
import { lowerBound, type PdfLetters, type SourceLetters } from './letters';

/** a run both sides hold: letter `s` of the source is letter `p` of the PDF, and so on for `length` letters */
export type Run = { s: number; p: number; length: number };

type Side = {
	source: string;
	pdf: string;
	/** the letters the PDF may print before source letter i */
	gap: (i: number) => number;
	/** where the PDF's text goes on after `p`, when what lies between is a page's foot, head or floats; -1 for nowhere */
	breakAfter: (p: number) => number;
};

// letters of the next run that must agree before a gap ends there
const SURE = 6;
// past a page's foot and head the next words are looked for further, so more of them must agree
const SURE_PAST_BREAK = 14;
const PAST_BREAK = 4000;
const BEFORE_BREAK = 900;
const MOST_STEPS = 4000;

function agree(a: string, i: number, b: string, j: number, most: number): number {
	let n = 0;
	while (n < most && i + n < a.length && j + n < b.length && a.charCodeAt(i + n) === b.charCodeAt(j + n)) n++;
	return n;
}

/** forward from source letter `i` and PDF letter `j`, for `want` source letters; the longest reading found */
function walk(side: Side, i: number, j: number, want: number): Run[] {
	const { source, pdf } = side;
	const end = Math.min(source.length, i + want);
	const seen = new Set<number>();
	let steps = 0;
	let best: Run[] = [];
	let reached = i;
	const path: Run[] = [];

	function nextGap(from: number): number {
		let k = from + 1;
		while (k < end && !side.gap(k)) k++;
		return k;
	}
	function note(at: number): void {
		if (at <= reached) return;
		reached = at;
		best = path.map((r) => ({ ...r }));
	}
	function go(s: number, p: number): boolean {
		if (s >= end) return true;
		const key = s * 4_194_304 + (p % 4_194_304);
		if (seen.has(key) || ++steps > MOST_STEPS) return false;
		seen.add(key);
		const stop = nextGap(s);
		const n = agree(source, s, pdf, p, stop - s);
		if (n) {
			path.push({ s, p, length: n });
			note(s + n);
		}
		if (n === stop - s ? cross(stop, p + n) : pastBreak(s + n, p + n)) return true;
		if (n) path.pop();
		return false;
	}
	/** over the markup before source letter `s`: nothing printed first, then more and more */
	function cross(s: number, p: number): boolean {
		if (s >= end) return true;
		const sure = Math.min(SURE, nextGap(s) - s);
		const head = source.slice(s, s + sure);
		const near = pdf.slice(p, p + side.gap(s) + sure);
		for (let k = near.indexOf(head); k >= 0; k = near.indexOf(head, k + 1)) {
			if (go(s, p + k)) return true;
			if (steps > MOST_STEPS) return false;
		}
		return pastBreak(s, p);
	}
	function pastBreak(s: number, p: number): boolean {
		const at = side.breakAfter(p);
		if (at < 0 || s + SURE_PAST_BREAK > source.length) return false;
		const k = pdf.slice(at, at + PAST_BREAK).indexOf(source.slice(s, s + SURE_PAST_BREAK));
		return k >= 0 && go(s, at + k);
	}
	if (go(i, j)) return path;
	return best;
}

function reversed(text: string): string {
	return [...text].reverse().join('');
}

/** both ways from a place the two share: `before` source letters back from it and `after` on from it, in order */
export function readBothWays(source: SourceLetters, pdf: PdfLetters, seed: { s: number; p: number }, before: number, after: number): Run[] {
	const { breaks } = pdf;
	const on = walk(
		{
			source: source.text,
			pdf: pdf.text,
			gap: (i) => source.gap[i],
			breakAfter: (p) => {
				const at = breaks[lowerBound(breaks, p)] ?? -1;
				return at >= 0 && at - p <= BEFORE_BREAK ? at : -1;
			}
		},
		seed.s,
		seed.p,
		after
	);
	// the same walk on the text turned round
	const room = before * 3 + PAST_BREAK + BEFORE_BREAK;
	const pFrom = Math.max(0, seed.p - room);
	const sFrom = Math.max(0, seed.s - before);
	const pdfBack = reversed(pdf.text.slice(pFrom, seed.p));
	const back = walk(
		{
			source: reversed(source.text.slice(sFrom, seed.s)),
			pdf: pdfBack,
			gap: (i) => source.gap[seed.s - i],
			breakAfter: (p) => {
				const at = breaks[lowerBound(breaks, seed.p - p + 1) - 1] ?? -1;
				return at > pFrom && seed.p - p - at <= PAST_BREAK ? seed.p - at : -1;
			}
		},
		0,
		0,
		before
	);
	const turned = back.map((r) => ({ s: seed.s - r.s - r.length, p: seed.p - r.p - r.length, length: r.length })).reverse();
	return [...turned, ...on];
}
