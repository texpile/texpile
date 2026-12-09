// which suggestion of a region a change between its two versions belongs to: the one nearest it in the text
import type { SourceMap } from '../../sourceSpans';
import { offsetAtPm } from '../../sourceMap';
import type { DiffRange } from '../../diff/sharedWords';

/** a suggestion's place in the region's new text and in its old one */
export type OwnedSpan = { id: string; from: number; to: number; oldFrom: number; oldTo: number };

function apart(from: number | null, to: number | null, a: number, b: number): number {
	if (from === null || to === null) return Infinity;
	return Math.max(0, from - b, a - to);
}

export function changeOwner(spans: readonly OwnedSpan[], newMap: SourceMap, oldMap: SourceMap): (c: DiffRange) => string {
	return (c) => {
		const b0 = offsetAtPm(newMap, c.fromB, 1);
		const b1 = offsetAtPm(newMap, c.toB, -1);
		const a0 = offsetAtPm(oldMap, c.fromA, 1);
		const a1 = offsetAtPm(oldMap, c.toA, -1);
		let best = spans[0];
		let near = Infinity;
		for (const s of spans) {
			const d = Math.min(apart(b0, b1, s.from, s.to), apart(a0, a1, s.oldFrom, s.oldTo));
			if (d < near) [best, near] = [s, d];
		}
		return best.id;
	};
}
