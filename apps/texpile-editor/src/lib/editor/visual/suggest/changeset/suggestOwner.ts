// which suggestion of a region a change between its two versions belongs to: the one nearest it in the text
import type { Node as PMNode } from 'prosemirror-model';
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
		const own = spans.find((s) => s.from === b0 && s.to === b1 && s.oldFrom === a0 && s.oldTo === a1);
		if (own) return own.id;
		let best = spans[0];
		let near = Infinity;
		for (const s of spans) {
			// as near, one that also adds or removes as the change does
			const unlike = +(c.toA > c.fromA && s.oldTo === s.oldFrom) + +(c.toB > c.fromB && s.to === s.from);
			const d = Math.min(apart(b0, b1, s.from, s.to), apart(a0, a1, s.oldFrom, s.oldTo)) * 4 + unlike;
			if (d < near) [best, near] = [s, d];
		}
		return best.id;
	};
}

// the diff widens a change to whole words; the suggestions say where the writer's change began and ended inside one
function sameText(oldDoc: PMNode, a: number, newDoc: PMNode, b: number, size: number): boolean {
	if (size <= 0) return false;
	const $a = oldDoc.resolve(a);
	const $b = newDoc.resolve(b);
	if (!$a.parent.isTextblock || !$b.parent.isTextblock || a + size > $a.end() || b + size > $b.end()) return false;
	const x = oldDoc.textBetween(a, a + size, '', '￼');
	return x.length === size && !x.includes('￼') && x === newDoc.textBetween(b, b + size, '', '￼');
}

/** added words cut at the suggestions they are, each its own: the diff puts "offline " before "opens" one letter late */
function addedInSpans(spans: readonly OwnedSpan[], c: DiffRange, b0: number, b1: number, newDoc: PMNode): DiffRange[] | null {
	const size = c.toB - c.fromB;
	const $c = newDoc.resolve(c.fromB);
	if (c.toA !== c.fromA || size === 0 || b1 - b0 !== size || !$c.parent.isTextblock || c.toB > $c.end()) return null;
	const held = spans.filter((s) => s.to > s.from && s.oldFrom === s.oldTo && s.from <= b1 && s.to >= b0);
	const first = held.findIndex((s, i) => {
		let end = s.to;
		for (let k = i + 1; end < s.from + size && held[k]?.from === end; k++) end = held[k].to;
		return end === s.from + size;
	});
	if (first < 0) return null;
	const by = held[first].from - b0;
	const from = c.fromB + by;
	if (from < $c.start() || from + size > $c.end()) return null;
	// moving it is the same change only where the words it moves over repeat
	const [lo, hi] = by < 0 ? [from, c.fromB] : [c.fromB, from];
	if (by !== 0 && !newDoc.slice(lo, hi).content.eq(newDoc.slice(lo + size, hi + size).content)) return null;
	const at = c.fromA + by;
	return held
		.slice(first)
		.filter((s) => s.to <= held[first].from + size)
		.map((s) => ({ fromA: at, toA: at, fromB: s.from - b0 + c.fromB, toB: s.to - b0 + c.fromB }));
}

/** `c` without the letters at its ends that both versions share outside the suggestions it holds */
export function clipToSpans(spans: readonly OwnedSpan[], newMap: SourceMap, oldMap: SourceMap, oldDoc: PMNode, newDoc: PMNode) {
	return (c: DiffRange): DiffRange[] => {
		const b0 = offsetAtPm(newMap, c.fromB, 1);
		const b1 = offsetAtPm(newMap, c.toB, -1);
		const a0 = offsetAtPm(oldMap, c.fromA, 1);
		const a1 = offsetAtPm(oldMap, c.toA, -1);
		if (b0 === null || b1 === null || a0 === null || a1 === null) return [c];
		const added = addedInSpans(spans, c, b0, b1, newDoc);
		if (added) return added;
		const held = spans.filter((s) => s.from <= b1 && s.to >= b0 && s.oldFrom <= a1 && s.oldTo >= a0);
		if (held.length === 0) return [c];
		const out = { ...c };
		const head = Math.min(...held.map((s) => s.from)) - b0;
		if (head === Math.min(...held.map((s) => s.oldFrom)) - a0 && sameText(oldDoc, c.fromA, newDoc, c.fromB, head)) {
			out.fromA += head;
			out.fromB += head;
		}
		const tail = b1 - Math.max(...held.map((s) => s.to));
		if (
			tail === a1 - Math.max(...held.map((s) => s.oldTo)) &&
			out.toA - tail >= out.fromA &&
			out.toB - tail >= out.fromB &&
			sameText(oldDoc, c.toA - tail, newDoc, c.toB - tail, tail)
		) {
			out.toA -= tail;
			out.toB -= tail;
		}
		return [out];
	};
}
