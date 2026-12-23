// A selection in the PDF as a range of its source, and a range of the source as stretches of the PDF
import { lowerBound, type SourceLetters } from './letters';
import { bestReadings, type Letters, type Reading } from './readings';
import type { Run } from './walk';

/** the surroundings that must agree when nothing else says a copy is the right one, unless the words are as long as this */
const SURE_CONTEXT = 16;
const SURE_ALONE = 40;
/** letters at each end of a long selection that must read whole when its middle does not */
const END = 30;
/** source letters a figure or a footnote may add between the two ends */
const MOST_BETWEEN = 3000;

export type Range = { from: number; to: number };

function isSure(reading: Reading): boolean {
	return reading.context >= SURE_CONTEXT || reading.inside >= SURE_ALONE;
}

/** the markup between two offsets: a formula, a citation */
function markupIn({ markup }: SourceLetters, from: number, to: number): Range | null {
	const inside = markup.filter(([a, b]) => b > from && a < to);
	return inside.length ? { from: Math.max(from, inside[0][0]), to: Math.min(to, inside[inside.length - 1][1]) } : null;
}

function letterEnd(text: string, at: number): number {
	return at + (text.codePointAt(at)! > 0xffff ? 2 : 1);
}

/** PDF letters `from` to `to` in the source; null when either end falls where the two disagree */
function sourceRange(source: SourceLetters, text: string, runs: Run[], from: number, to: number): Range | null {
	const first = runs.findIndex((r) => r.p + r.length > from);
	const last = runs.findLastIndex((r) => r.p < to);
	if (first < 0 || last < 0) return null;
	const a = runs[first];
	const b = runs[last];
	const startsInRun = a.p <= from;
	const endsInRun = b.p + b.length >= to;
	if ((!startsInRun && first === 0) || (!endsInRun && last === runs.length - 1)) return null;
	function between(k: number): Range | null {
		const before = runs[k - 1];
		return markupIn(source, letterEnd(text, source.at[before.s + before.length - 1]), source.at[runs[k].s]);
	}
	const start = startsInRun ? source.at[a.s + from - a.p] : (between(first)?.from ?? source.at[a.s]);
	const lastLetter = source.at[endsInRun ? b.s + to - 1 - b.p : b.s + b.length - 1];
	const end = endsInRun ? letterEnd(text, lastLetter) : (between(last + 1)?.to ?? letterEnd(text, lastLetter));
	return end > start ? { from: start, to: end } : null;
}

/** how many PDF letters of `range` the reading accounts for, with what the source's markup prints between two runs */
function printedIn(source: SourceLetters, runs: Run[], range: Range): number {
	let count = 0;
	runs.forEach((r, k) => {
		const before = runs[k - 1];
		const end = before ? before.p + before.length : r.p;
		const start = r.p - end <= source.gap[r.s] ? end : r.p;
		count += Math.max(0, Math.min(range.to, r.p + r.length) - Math.max(range.from, start));
	});
	return count;
}

function nearest<T>(list: T[], distance: (item: T) => number): T {
	return list.reduce((best, item) => (distance(item) < distance(best) ? item : best));
}

/** a whole reading of the letters, or null */
function readInSource(letters: Letters, text: string, from: number, to: number, near: number | null, sure: boolean): Range | null {
	const found = bestReadings(letters, 'p', from, to)
		.filter((r) => (!sure || isSure(r)) && printedIn(letters.source, r.runs, { from, to }) * 2 >= to - from)
		.flatMap((r) => sourceRange(letters.source, text, r.runs, from, to) ?? []);
	if (!found.length) return null;
	return near === null ? found[0] : nearest(found, (range) => Math.abs(range.from - near));
}

/**
 * Where PDF letters `from` to `to` stand in the source. `near`, the offset SyncTeX names, picks between copies nothing
 * else tells apart. `sure`: only where the surroundings agree too
 */
export function placeInSource(letters: Letters, text: string, from: number, to: number, near: number | null, sure: boolean): Range | null {
	const whole = readInSource(letters, text, from, to, near, sure);
	if (whole || to - from < 2 * END) return whole;
	// a footnote, a figure or the next column stands in the middle: the two ends say where it runs
	const start = readInSource(letters, text, from, from + END, near, sure);
	const end = start && readInSource(letters, text, to - END, to, near === null ? null : start.to, sure);
	if (!end || end.to <= start.to) return null;
	const { at } = letters.source;
	return lowerBound(at, end.to) - lowerBound(at, start.from) <= 2 * (to - from) + MOST_BETWEEN ? { from: start.from, to: end.to } : null;
}

/** the stretches of the PDF that source offsets `range` print as; empty when they are not in it */
export function placeInPdf(letters: Letters, range: Range): Range[] {
	const { source } = letters;
	const from = lowerBound(source.at, range.from);
	const to = lowerBound(source.at, range.to);
	const own = markupIn(source, range.from, Math.min(range.to, source.at[from] ?? range.to));
	const last = to > from ? markupIn(source, source.at[to - 1], range.to) : null;
	// what prints between two letters is not told apart, so it goes with the range's words only when the markup there is
	// all the range's; a formula alone takes what it has room for
	function shared(a: number, b: number): boolean {
		return !!markupIn(source, a, b);
	}
	const before = from > 0 ? source.at[from - 1] + 1 : 0;
	let leading = own ? own.to - own.from : 0;
	if (to > from && shared(before, range.from)) leading = 0;
	const trailing = last && !shared(range.to, source.at[to] ?? range.to) ? Infinity : 0;
	return stretchesOf(letters, from, to, leading, trailing);
}

function stretchesOf(letters: Letters, from: number, to: number, leading: number, trailing: number): Range[] {
	const { source } = letters;
	const reading = bestReadings(letters, 's', from, to)[0];
	if (!reading || !isSure(reading)) return [];
	const { runs } = reading;
	const out: Range[] = [];
	function add(a: number, b: number): void {
		const before = out[out.length - 1];
		if (b <= a) return;
		if (before?.to === a) before.to = b;
		else out.push({ from: a, to: b });
	}
	runs.forEach((r, k) => {
		const before = runs[k - 1];
		// what the PDF prints for the markup between two runs, and not a page's foot and head
		const printed = before ? r.p - before.p - before.length : 0;
		if (before && printed <= source.gap[r.s]) {
			const inside = r.s > from && r.s < to;
			if (inside || (r.s === from && printed <= leading) || (r.s === to && printed <= trailing)) add(before.p + before.length, r.p);
		}
		const a = Math.max(r.s, from);
		const b = Math.min(r.s + r.length, to);
		if (b > a) add(r.p + a - r.s, r.p + b - r.s);
	});
	// the reading stopped at a footnote or a figure: the rest stands on past it
	const first = Math.max(from, runs[0].s);
	const last = Math.min(to, runs[runs.length - 1].s + runs[runs.length - 1].length);
	const before = first - from >= END && first < to ? stretchesOf(letters, from, first, leading, 0) : [];
	const after = to - last >= END && last > from ? stretchesOf(letters, last, to, 0, trailing) : [];
	return [...before, ...out, ...after];
}
