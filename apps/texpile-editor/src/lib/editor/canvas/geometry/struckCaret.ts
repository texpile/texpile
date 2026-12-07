// the caret beside a suggestion's struck words: after those whose widget side is below 0, before the rest
import type { LineFragment } from '../contracts/layoutTypes';
import { hasPositions, type PlacedTextblock } from './lineIndex';

export type StruckCaret = {
	readonly index: number;
	/** from the textblock's border box */
	readonly x: number;
	/** what the caret touches, for its height */
	readonly fragment: LineFragment & { kind: 'text' | 'struck' | 'atomic' };
};

type Beside = {
	readonly index: number;
	readonly fragment: LineFragment & { kind: 'text' | 'struck' | 'atomic' };
	readonly before: boolean;
};

/** null where no struck words stand at the offset on the lines holding it */
export function caretBesideStruck(
	textblock: PlacedTextblock,
	lines: readonly number[],
	offset: number,
	affinity: -1 | 1
): StruckCaret | null {
	const beside: Beside[] = [];
	for (const index of lines)
		for (const fragment of textblock.lines[index].fragments) {
			if (fragment.kind === 'struck' && fragment.at === offset) beside.push({ index, fragment, before: fragment.side < 0 });
			else if (hasPositions(fragment) && fragment.to > fragment.from) {
				if (fragment.from < offset && offset < fragment.to) return null;
				if (fragment.to === offset) beside.push({ index, fragment, before: true });
				else if (fragment.from === offset) beside.push({ index, fragment, before: false });
			}
		}
	if (!beside.some((b) => b.fragment.kind === 'struck')) return null;
	const before = beside.findLast((b) => b.before);
	const after = beside.find((b) => !b.before);
	const end = before && { index: before.index, x: before.fragment.x + before.fragment.width, fragment: before.fragment };
	const start = after && { index: after.index, x: after.fragment.x, fragment: after.fragment };
	if (!end || !start) return end ?? start ?? null;
	// the two sides on two lines are a soft break, as anywhere else
	return end.index === start.index || affinity < 0 ? end : start;
}

type StruckFragment = LineFragment & { kind: 'struck' };

function struckOn(textblock: PlacedTextblock, line: number, at: number): StruckFragment[] {
	return textblock.lines[line].fragments.filter((f): f is StruckFragment => f.kind === 'struck' && f.at === at);
}

/** the side of the struck words at `at` a point on line `index` falls on: they read as one run, halved by width */
export function sideOfStruck(textblock: PlacedTextblock, index: number, at: number, x: number): { key: string; side: -1 | 1 } | null {
	const here = struckOn(textblock, index, at);
	if (!here.length) return null;
	const run = textblock.lines.flatMap((_, line) => struckOn(textblock, line, at));
	const total = run.reduce((sum, f) => sum + f.width, 0);
	const key = here[0].widget;
	let read = 0;
	for (const f of run) {
		if (here.includes(f) && x >= f.x && x < f.x + f.width) return { key, side: read + x - f.x < total / 2 ? -1 : 1 };
		read += f.width;
	}
	return { key, side: x < here[0].x ? -1 : 1 };
}
