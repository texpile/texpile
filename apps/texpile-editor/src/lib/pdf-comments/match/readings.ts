// The places on one side whose letters read on alongside the words picked on the other
import type { PdfLetters, SourceLetters } from './letters';
import { readBothWays, type Run } from './walk';

/** letters either side of the words that tell their copies apart */
const CONTEXT = 40;
/** looked at when that many leave two copies equal: a caption or a sentence the paper prints twice */
const WIDE_CONTEXT = 400;
const PROBE = 12;
const SHORTEST_PROBE = 4;
const MOST_COPIES = 60;

export type Reading = {
	runs: Run[];
	/** how many of the letters around the words agree */
	context: number;
	/** how many of the words' own letters agree */
	inside: number;
};

export type Letters = { source: SourceLetters; pdf: PdfLetters };

/** where to start from: the words themselves, then what surrounds them */
function probeSpots(length: number, from: number, to: number): { at: number; size: number }[] {
	const out: { at: number; size: number }[] = [];
	if (to - from >= SHORTEST_PROBE) {
		const size = Math.min(PROBE, to - from);
		const last = to - size;
		const step = Math.max(1, Math.ceil((last - from) / 5));
		for (let at = from; at <= last; at += step) out.push({ at, size });
	}
	for (const at of [from - PROBE, to, from - 2 * PROBE, to + PROBE]) if (at >= 0 && at + PROBE <= length) out.push({ at, size: PROBE });
	return out;
}

/** null when there are too many to be worth telling apart */
function copiesOf(needle: string, text: string): number[] | null {
	const out: number[] = [];
	for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) {
		if (out.push(at) > MOST_COPIES) return null;
	}
	return out;
}

function overlap(run: Run, side: 's' | 'p', from: number, to: number): number {
	return Math.max(0, Math.min(run[side] + run.length, to) - Math.max(run[side], from));
}

function readingOf(runs: Run[], side: 's' | 'p', from: number, to: number, reach: number): Reading {
	const inside = runs.reduce((n, r) => n + overlap(r, side, from, to), 0);
	const context = runs.reduce((n, r) => n + overlap(r, side, from - reach, from) + overlap(r, side, to, to + reach), 0);
	return { runs, inside, context };
}

function agreed(r: Reading): number {
	return r.inside + r.context;
}

/** the readings that agree with most letters: several only when nothing around them tells them apart */
export function bestReadings(letters: Letters, side: 's' | 'p', from: number, to: number): Reading[] {
	const { source, pdf } = letters;
	const near = distinctReadings(letters, side, from, to);
	const most = Math.max(...near.map(agreed));
	const best = near.filter((r) => agreed(r) === most);
	if (best.length < 2) return best;
	const wide = best.map(({ runs: [seed] }) => {
		const at = seed[side];
		const runs = readBothWays(source, pdf, seed, Math.max(0, at - from) + WIDE_CONTEXT, Math.max(0, to - at) + WIDE_CONTEXT);
		return agreed(readingOf(runs, side, from, to, WIDE_CONTEXT));
	});
	return best.filter((_, k) => wide[k] === Math.max(...wide));
}

/** every place letters `from` to `to` of `side` read on from */
function distinctReadings({ source, pdf }: Letters, side: 's' | 'p', from: number, to: number): Reading[] {
	const own = side === 's' ? source.text : pdf.text;
	const other = side === 's' ? pdf.text : source.text;
	const out: Reading[] = [];
	for (const { at, size } of probeSpots(own.length, from, to)) {
		for (const copy of copiesOf(own.slice(at, at + size), other) ?? []) {
			const seed = side === 's' ? { s: at, p: copy } : { s: copy, p: at };
			if (out.some((o) => o.runs.some((r) => seed.s - r.s === seed.p - r.p && seed.s >= r.s && seed.s < r.s + r.length))) continue;
			const runs = readBothWays(source, pdf, seed, Math.max(0, at - from) + CONTEXT, Math.max(0, to - at) + CONTEXT);
			out.push(readingOf(runs, side, from, to, CONTEXT));
		}
	}
	return out;
}
