// a paragraph split in two, or paragraphs joined into one: drawn as the words around the break, the way the editor records it
import type { Node as PMNode } from 'prosemirror-model';
import type { Transform } from 'prosemirror-transform';
import type { DiffRange } from '../../diff/sharedWords';
import { REMOVED, suggestionOf } from '../suggestSchema';

/** a change across the break between textblocks of one kind: `blocks` are the starts of the side that has several */
export type BreakRun = DiffRange & { breaks: 'split' | 'joined'; blocks: number[]; depth: number };

function startsOf(node: PMNode, start: number, first: number, end: number): number[] {
	const out: number[] = [];
	let pos = start;
	for (let i = 0; i < end; i++) {
		if (i >= first) out.push(pos);
		pos += node.child(i).nodeSize;
	}
	return out;
}

/** the types from a block down to the one textblock it holds (a list item's paragraph), or null */
function lineOf(node: PMNode): string[] | null {
	if (node.isTextblock) return [node.type.name];
	if (node.childCount !== 1 || node.isAtom) return null;
	const inner = lineOf(node.firstChild!);
	return inner && [node.type.name, ...inner];
}

function sameLines(node: PMNode, first: number, end: number, kind: string): boolean {
	for (let i = first; i < end; i++) if (lineOf(node.child(i))?.join(' ') !== kind) return false;
	return true;
}

/** how deep the textblocks of a run lie when the run is one block on one side and several of its kind on the other */
export function breakDepth(a: PMNode, a0: number, a1: number, b: PMNode, b0: number, b1: number): number {
	if (a1 <= a0 || b1 <= b0 || (a1 - a0 !== 1 && b1 - b0 !== 1) || (a1 - a0 === 1 && b1 - b0 === 1)) return 0;
	const line = lineOf(a.child(a0));
	if (!line || !sameLines(a, a0, a1, line.join(' ')) || !sameLines(b, b0, b1, line.join(' '))) return 0;
	// items joined are drawn whole, as the editor records them
	if (line.length > 1 && a1 - a0 > 1) return 0;
	return line.length;
}

/** `c` as a break run when one side is a single textblock and the other several of its kind, the change inside them */
export function breakOf(
	c: DiffRange,
	a: PMNode,
	b: PMNode,
	span: { a0: number; a1: number; b0: number; b1: number; aStart: number; bStart: number }
): BreakRun | null {
	const { a0, a1, b0, b1, aStart, bStart } = span;
	const depth = breakDepth(a, a0, a1, b, b0, b1);
	if (!depth) return null;
	const one = a1 - a0 === 1 ? 'a' : 'b';
	const as = startsOf(a, aStart, a0, a1);
	const bs = startsOf(b, bStart, b0, b1);
	const aEnd = as[as.length - 1] + a.child(a1 - 1).nodeSize;
	const bEnd = bs[bs.length - 1] + b.child(b1 - 1).nodeSize;
	// the change starts and ends inside the blocks' words, never on a block's own edge
	if (c.fromA < as[0] + depth || c.toA > aEnd - depth || c.fromB < bs[0] + depth || c.toB > bEnd - depth) return null;
	return { ...c, breaks: one === 'a' ? 'split' : 'joined', blocks: one === 'a' ? bs : as, depth };
}

function setSuggest(tr: Transform, pos: number, change: Record<string, string>): void {
	const node = tr.doc.nodeAt(pos);
	if (node) tr.setNodeAttribute(pos, 'suggest', { ...(suggestionOf(node) ?? {}), ...change });
}

/** the removed words of the old blocks in `from`..`to`, one run per block */
function removedPieces(oldDoc: PMNode, from: number, to: number, id: string): PMNode[][] {
	if (to <= from) return [];
	const mark = oldDoc.type.schema.marks[REMOVED].create({ id });
	const pieces: PMNode[][] = [];
	oldDoc.nodesBetween(from, to, (node, pos) => {
		if (!node.isTextblock) return true;
		const nodes: PMNode[] = [];
		const start = Math.max(from, pos + 1);
		const end = Math.min(to, pos + node.nodeSize - 1);
		if (end > start) oldDoc.slice(start, end).content.forEach((n) => nodes.push(n.mark(mark.addToSet(n.marks))));
		pieces.push(nodes);
		return false;
	});
	return pieces;
}

/** writes the break run into `tr` (still the new doc at and after the run): added words marked, old words put back flagged */
export function writeBreak(
	tr: Transform,
	oldDoc: PMNode,
	r: BreakRun,
	ownerOf: (c: DiffRange) => string,
	markAdded: (from: number, to: number, id: string) => void
): void {
	const removed = ownerOf({ ...r, toB: r.fromB });
	if (r.breaks === 'split') {
		// the old version joins each textblock to the next, up to the last, as the editor records it
		for (const [k, pos] of r.blocks.slice(0, -1).entries()) {
			const end = r.blocks[k + 1] - r.depth;
			setSuggest(tr, pos + r.depth - 1, { split: ownerOf({ fromA: r.fromA, toA: r.fromA, fromB: end, toB: end + 2 * r.depth }) });
		}
		if (r.toB > r.fromB) markAdded(r.fromB, r.toB, ownerOf({ ...r, toA: r.fromA }));
		const gone = removedPieces(oldDoc, r.fromA, r.toA, removed).flat();
		if (gone.length) tr.insert(r.fromB, gone);
		return;
	}
	if (r.toB > r.fromB) markAdded(r.fromB, r.toB, ownerOf({ ...r, toA: r.fromA }));
	const pieces = removedPieces(oldDoc, r.fromA, r.toA, removed);
	for (let k = pieces.length - 1; k >= 0; k--) {
		if (pieces[k].length) tr.insert(r.fromB, pieces[k]);
		if (k === 0) break;
		tr.split(r.fromB, r.depth);
		// the new version joins it to the next
		const end = r.blocks[k] - r.depth;
		setSuggest(tr, tr.doc.resolve(r.fromB).before(), {
			joined: ownerOf({ fromA: end, toA: end + 2 * r.depth, fromB: r.fromB, toB: r.fromB })
		});
	}
}

function edgeLine(node: PMNode, end: boolean): string {
	let n = node;
	while (!n.isTextblock && n.childCount) n = end ? n.lastChild! : n.firstChild!;
	return n.textContent;
}

function shared(x: string, y: string, end: boolean): number {
	let k = 0;
	function at(s: string, i: number): string {
		return end ? s[s.length - 1 - i] : s[i];
	}
	while (k < x.length && k < y.length && at(x, k) === at(y, k)) k++;
	return k;
}

/** a textblock beside a container joined into its edge line, or split out of it: the editor records those blocks whole */
export function crossesContainerEdge(a: PMNode, a0: number, a1: number, b: PMNode, b0: number, b1: number): boolean {
	function moved(x: PMNode, x0: number, x1: number, y: PMNode, y0: number, y1: number): boolean {
		for (let i = x0; i + 1 < x1; i++)
			for (const [box, line, end] of [
				[x.child(i), x.child(i + 1), true],
				[x.child(i + 1), x.child(i), false]
			] as const) {
				if (box.isTextblock || !line.isTextblock) continue;
				for (let j = y0; j < y1; j++) {
					const twin = y.child(j);
					if (twin.type !== box.type || twin.isTextblock) continue;
					const now = edgeLine(twin, end);
					if (shared(now, line.textContent, end) > shared(now, edgeLine(box, end), end)) return true;
				}
			}
		return false;
	}
	return moved(a, a0, a1, b, b0, b1) || moved(b, b0, b1, a, a0, a1);
}
