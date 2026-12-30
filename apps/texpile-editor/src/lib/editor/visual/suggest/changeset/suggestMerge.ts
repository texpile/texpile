// the editor's document for a file with suggestions: the new version with the old one's words put back beside it, flagged
import { ChangeSet, simplifyChanges } from 'prosemirror-changeset';
import { StepMap, Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { buildChangesForInts } from '$lib/diff/lcs/diff';
import { changeTokens, contentMarkupKey, PROVENANCE, sameContentMarkup } from '../../diff/changeTokens';
import { sharedWordsGivenBack, type DiffRange } from '../../diff/sharedWords';
import { selfRenderedAround, isSelfRendered } from '../../diff/selfRendered';
import { ADDED, REMOVED } from '../suggestSchema';
import type { SourceMap } from '../../sourceSpans';
import { breakDepth, breakOf, crossesContainerEdge, writeBreak, type BreakRun } from './suggestBreaks';

/** a run of children of one container, in both versions: old `a0..a1`, new `b0..b1` (end exclusive) */
type BlockRun = {
	depth: number;
	at: number;
	a0: number;
	a1: number;
	b0: number;
	b1: number;
	aFrom: number;
	aTo: number;
	bFrom: number;
	bTo: number;
};
type WordRun = DiffRange;
/** each top-level block's source, by index, for the old and new docs */
export type BlockTexts = { old: readonly (string | null)[]; new: readonly (string | null)[] };
/** a block both versions have whose own record differs: the old one's attributes, for the old version */
type Stamp = { at: number; was: Record<string, unknown> };

/** where blocks differ, as ranges of both docs, down through containers of one kind: identical blocks never reach
 *  the diff, which gives up past 5000 changed tokens and marks the whole range */
function blockSteps(oldDoc: PMNode, newDoc: PMNode, stamps: Stamp[], texts?: BlockTexts): { maps: StepMap[]; whole: BlockRun[] } {
	const keys = new Map<string, number>();
	// blocks the same apart from their record of the source (an item of an edited list) are the same blocks
	function keyOf(n: PMNode, text?: string | null): number {
		const k = JSON.stringify(n.toJSON(), (key, v) => (PROVENANCE.has(key) ? undefined : v)) + (text ?? '');
		let id = keys.get(k);
		if (id === undefined) keys.set(k, (id = keys.size + 1));
		return id;
	}
	const whole: BlockRun[] = [];
	// the same blocks, down to their parts, where the old one's record differs
	function stampAll(was: PMNode, now: PMNode, at: number): void {
		if (was.eq(now)) return;
		stamp(stamps, was, now, at);
		if (!was.isTextblock) now.forEach((child, offset, i) => stampAll(was.child(i), child, at + 1 + offset));
	}
	const ranges: number[] = [];
	function align(a: PMNode, b: PMNode, aStart: number, bStart: number, depth: number): void {
		const ia = new Int32Array(a.childCount);
		const ib = new Int32Array(b.childCount);
		a.forEach((c, _o, i) => (ia[i] = keyOf(c, depth === 0 ? texts?.old[i] : null)));
		b.forEach((c, _o, i) => (ib[i] = keyOf(c, depth === 0 ? texts?.new[i] : null)));
		const sa = starts(a, aStart);
		const sb = starts(b, bStart);
		let i = 0;
		let j = 0;
		function asRange(a0: number, a1: number, b0: number, b1: number): void {
			if (a0 < a1 || b0 < b1) ranges.push(sa[a0], sa[a1] - sa[a0], sb[b1] - sb[b0]);
		}
		function inside(x: number, y: number): void {
			const before = ranges.length + whole.length;
			stamp(stamps, a.child(x), b.child(y), sb[y]);
			align(a.child(x), b.child(y), sa[x] + 1, sb[y] + 1, depth + 1);
			if (ranges.length + whole.length === before) asWhole(x, x + 1, y, y + 1);
		}
		// containers of one kind on both sides (a list that lost an item to a paragraph) are compared inside
		function pairContainers(a0: number, a1: number, b0: number, b1: number): void {
			const kinds = new Map<string, number>();
			let lone = 0;
			function kindOf(n: PMNode): number {
				if (!descends(n, n)) return --lone;
				const k = contentMarkupKey(n);
				let id = kinds.get(k);
				if (id === undefined) kinds.set(k, (id = kinds.size + 1));
				return id;
			}
			const ka = Int32Array.from({ length: a1 - a0 }, (_, k) => kindOf(a.child(a0 + k)));
			const kb = Int32Array.from({ length: b1 - b0 }, (_, k) => kindOf(b.child(b0 + k)));
			let x = a0;
			let y = b0;
			for (let c = buildChangesForInts(ka, kb); c; c = c.link) {
				for (; x < a0 + c.line0; x++, y++) inside(x, y);
				asRange(x, a0 + c.line0 + c.deleted, y, b0 + c.line1 + c.inserted);
				x = a0 + c.line0 + c.deleted;
				y = b0 + c.line1 + c.inserted;
			}
			for (; x < a1; x++, y++) inside(x, y);
		}
		function sameUpTo(end: number): void {
			for (; i < end; i++, j++) stampAll(a.child(i), b.child(j), sb[j]);
		}
		function asWhole(a0: number, a1: number, b0: number, b1: number): void {
			whole.push({ depth, at: bStart, a0, a1, b0, b1, aFrom: sa[a0], aTo: sa[a1], bFrom: sb[b0], bTo: sb[b1] });
		}
		for (let c = buildChangesForInts(ia, ib); c; c = c.link) {
			sameUpTo(c.line0);
			i = c.line0 + c.deleted;
			j = c.line1 + c.inserted;
			let [a0, a1, b0, b1] = [c.line0, c.line0 + c.deleted, c.line1, c.line1 + c.inserted];
			// a block whose source differs where the document holds nothing of it (a comment ending a line) is shown whole;
			// an item that became its list's only one gained a source of its own and is the same item
			function sameShown(x: number, y: number): boolean {
				if (keyOf(a.child(x)) !== keyOf(b.child(y))) return false;
				if (texts?.old[x] != null && texts?.new[y] != null) asWhole(x, x + 1, y, y + 1);
				else stampAll(a.child(x), b.child(y), sb[y]);
				return true;
			}
			for (; a0 < a1 && b0 < b1 && sameShown(a0, b0); a0++, b0++);
			for (; a1 > a0 && b1 > b0 && sameShown(a1 - 1, b1 - 1); a1--, b1--);
			if (a0 === a1 && b0 === b1) continue;
			// an item split in two is diffed as words across the break, never as an item changed and one added
			if (depth === 0 && breakDepth(a, a0, a1, b, b0, b1) > 1) asRange(a0, a1, b0, b1);
			else if (crossesContainerEdge(a, a0, a1, b, b0, b1)) asWhole(a0, a1, b0, b1);
			else pairContainers(a0, a1, b0, b1);
		}
		sameUpTo(a.childCount);
	}
	align(oldDoc, newDoc, 0, 0, 0);
	// one map per range, each over the doc the ones before it made: changeset reads a map of several ranges wrong
	const maps: StepMap[] = [];
	let shift = 0;
	for (let i = 0; i < ranges.length; i += 3) {
		maps.push(new StepMap([ranges[i] + shift, ranges[i + 1], ranges[i + 2]]));
		shift += ranges[i + 2] - ranges[i + 1];
	}
	return { maps, whole };
}

/** the source of each top-level block that is a construct of its own (an item of a list is not), with the bytes before it */
export function topBlockTexts(doc: PMNode, map: SourceMap, text: string): (string | null)[] {
	const at = new Map(map.blocks.map((b, i) => [`${b.pmFrom} ${b.pmTo}`, i]));
	const out: (string | null)[] = [];
	doc.forEach((node, offset) => {
		const i = at.get(`${offset} ${offset + node.nodeSize}`);
		out.push(i === undefined ? null : text.slice(i > 0 ? map.blocks[i - 1].srcTo : map.blocks[i].srcFrom, map.blocks[i].srcTo));
	});
	return out;
}

function stamp(stamps: Stamp[], was: PMNode, now: PMNode, at: number): void {
	const { suggest: _, ...attrs }: Record<string, unknown> = was.attrs;
	// a region's parse starts at its first block and cannot know that block's gap
	if (attrs.typGap === null) delete attrs.typGap;
	if (!now.hasMarkup(now.type, { ...now.attrs, ...attrs }) && !stamps.some((s) => s.at === at)) stamps.push({ at, was: attrs });
}

function starts(node: PMNode, start: number): number[] {
	const out: number[] = [];
	node.forEach((_c, offset) => out.push(start + offset));
	out.push(start + node.content.size);
	return out;
}

/** what changed between the old and new docs, in words */
export function versionChanges(
	oldDoc: PMNode,
	newDoc: PMNode,
	stamps: Stamp[] = [],
	texts?: BlockTexts
): { changes: DiffRange[]; whole: BlockRun[] } {
	const { maps, whole } = blockSteps(oldDoc, newDoc, stamps, texts);
	if (oldDoc.eq(newDoc) && !whole.length) return { changes: [], whole };
	const set = ChangeSet.create(oldDoc, undefined, changeTokens).addSteps(newDoc, maps, null);
	return { changes: sharedWordsGivenBack(simplifyChanges(set.changes, newDoc), oldDoc, newDoc), whole };
}

/** a change inside a formula or a raw chip takes the whole of it */
function widenToSelfRendered(c: DiffRange, oldDoc: PMNode, newDoc: PMNode): DiffRange {
	function start(doc: PMNode, pos: number): number {
		return selfRenderedAround(doc, pos)?.from ?? pos;
	}
	function end(doc: PMNode, pos: number): number {
		return selfRenderedAround(doc, pos)?.to ?? pos;
	}
	return { fromA: start(oldDoc, c.fromA), toA: end(oldDoc, c.toA), fromB: start(newDoc, c.fromB), toB: end(newDoc, c.toB) };
}

// two edits inside one formula are one change of it
function joinOverlaps(changes: DiffRange[]): DiffRange[] {
	const out: DiffRange[] = [];
	for (const c of changes) {
		const last = out[out.length - 1];
		if (last && (c.fromA < last.toA || c.fromB < last.toB))
			out[out.length - 1] = { fromA: last.fromA, toA: Math.max(last.toA, c.toA), fromB: last.fromB, toB: Math.max(last.toB, c.toB) };
		else out.push(c);
	}
	return out;
}

/** children of `node` (content starting at `start`) a range touches: [first, end) */
function childSpan(node: PMNode, start: number, from: number, to: number): [number, number] {
	let first = -1;
	let end = -1;
	let pos = start;
	for (let i = 0; i < node.childCount; i++) {
		const next = pos + node.child(i).nodeSize;
		if (from === to) {
			if (from === pos) return [i, i];
			if (from > pos && from < next) return [i, i + 1];
		} else if (from < next && to > pos) {
			if (first < 0) first = i;
			end = i + 1;
		}
		pos = next;
	}
	return first < 0 ? [node.childCount, node.childCount] : [first, end];
}

function childStart(node: PMNode, start: number, index: number): number {
	let pos = start;
	for (let i = 0; i < index; i++) pos += node.child(i).nodeSize;
	return pos;
}

// formulas and figures are shown whole: their parts are no units a writer reads
const WHOLE = /math|equation|figure/;

function descends(a: PMNode, b: PMNode): boolean {
	return sameContentMarkup(a, b) && !a.isTextblock && !a.isLeaf && !isSelfRendered(a) && !WHOLE.test(a.type.name);
}

/** the level a change sits at: words in one textblock, or a run of blocks of one container */
function placeChange(c: DiffRange, oldDoc: PMNode, newDoc: PMNode, stamps: Stamp[]): WordRun | BlockRun | BreakRun {
	let a = oldDoc;
	let b = newDoc;
	let aStart = 0;
	let bStart = 0;
	for (let depth = 0; ; depth++) {
		if (a.isTextblock && b.isTextblock) return c;
		const [a0, a1] = childSpan(a, aStart, c.fromA, c.toA);
		const [b0, b1] = childSpan(b, bStart, c.fromB, c.toB);
		const single = a1 - a0 === 1 && b1 - b0 === 1;
		const aIn = single && c.fromA > childStart(a, aStart, a0) && c.toA < childStart(a, aStart, a1);
		const bIn = single && c.fromB > childStart(b, bStart, b0) && c.toB < childStart(b, bStart, b1);
		if (single && aIn && bIn && (descends(a.child(a0), b.child(b0)) || (a.child(a0).isTextblock && b.child(b0).isTextblock))) {
			stamp(stamps, a.child(a0), b.child(b0), childStart(b, bStart, b0));
			aStart = childStart(a, aStart, a0) + 1;
			bStart = childStart(b, bStart, b0) + 1;
			a = a.child(a0);
			b = b.child(b0);
			continue;
		}
		const broken = depth === 0 ? breakOf(c, a, b, { a0, a1, b0, b1, aStart, bStart }) : null;
		if (broken) return broken;
		const aFrom = childStart(a, aStart, a0);
		const bFrom = childStart(b, bStart, b0);
		return { depth, at: bStart, a0, a1, b0, b1, aFrom, aTo: childStart(a, aStart, a1), bFrom, bTo: childStart(b, bStart, b1) };
	}
}

function isBlockRun(r: WordRun | BlockRun | BreakRun): r is BlockRun {
	return 'a0' in r;
}

function isBreakRun(r: WordRun | BlockRun | BreakRun): r is BreakRun {
	return 'breaks' in r;
}

/** runs of one container that touch or overlap are one */
function joinRuns(runs: BlockRun[]): BlockRun[] {
	const out: BlockRun[] = [];
	for (const r of [...runs].sort((x, y) => x.bFrom - y.bFrom || x.aFrom - y.aFrom)) {
		const last = out.at(-1);
		if (last && last.at === r.at && (r.bFrom <= last.bTo || r.aFrom <= last.aTo)) {
			last.a1 = Math.max(last.a1, r.a1);
			last.b1 = Math.max(last.b1, r.b1);
			last.aTo = Math.max(last.aTo, r.aTo);
			last.bTo = Math.max(last.bTo, r.bTo);
			continue;
		}
		out.push({ ...r });
	}
	// a run inside another run's blocks is part of it
	return out.filter(
		(r) =>
			!out.some(
				(o) =>
					o !== r &&
					o.bFrom <= r.bFrom &&
					r.bTo <= o.bTo &&
					o.aFrom <= r.aFrom &&
					r.aTo <= o.aTo &&
					(o.bTo > o.bFrom || o.aTo > o.aFrom) &&
					o.depth < r.depth
			)
	);
}

/** which suggestion a change between the two docs belongs to */
export type ChangeOwner = (change: DiffRange) => string;

let counter = 0;

/** the new doc with the old version's words and blocks beside it: old flagged removed, new flagged added */
export function mergeVersions(
	oldDoc: PMNode,
	newDoc: PMNode,
	ownerOf: ChangeOwner = () => `s${counter++}`,
	texts?: BlockTexts,
	clip: (c: DiffRange) => DiffRange[] = (c) => [c]
): PMNode {
	const stamps: Stamp[] = [];
	const found = versionChanges(oldDoc, newDoc, stamps, texts);
	const changes = joinOverlaps(found.changes.flatMap(clip).map((c) => widenToSelfRendered(c, oldDoc, newDoc)));
	const placed = changes.map((c) => placeChange(c, oldDoc, newDoc, stamps));
	const blocks = joinRuns([...placed.filter(isBlockRun), ...found.whole]);
	function outside(w: WordRun): boolean {
		return !blocks.some((r) => w.fromB >= r.bFrom && w.toB <= r.bTo && r.bTo > r.bFrom);
	}
	const words = placed.filter((p): p is WordRun => !isBlockRun(p) && !isBreakRun(p)).filter(outside);
	const breaks = placed.filter(isBreakRun).filter(outside);
	const schema = newDoc.type.schema;
	type Edit = { at: number; run: () => void };
	const edits: Edit[] = [];
	const tr = new Transform(newDoc);
	for (const s of stamps) tr.setNodeAttribute(s.at, 'suggest', { was: s.was });
	for (const r of blocks) {
		const id = ownerOf({ fromA: r.aFrom, toA: r.aTo, fromB: r.bFrom, toB: r.bTo });
		edits.push({
			at: r.bFrom,
			run: () => {
				for (let p = r.bFrom; p < r.bTo;) {
					const node = tr.doc.nodeAt(p)!;
					tr.setNodeAttribute(p, 'suggest', { added: id });
					p += node.nodeSize;
				}
				const gone: PMNode[] = [];
				oldDoc.nodesBetween(r.aFrom, r.aTo, (node, at) => {
					if (at < r.aFrom || at >= r.aTo) return true;
					gone.push(node.type.create({ ...node.attrs, suggest: { removed: id } }, node.content, node.marks));
					return false;
				});
				if (gone.length) tr.insert(r.bFrom, gone);
			}
		});
	}
	for (const w of words) {
		const id = ownerOf(w);
		edits.push({
			at: w.fromB,
			run: () => {
				if (w.toB > w.fromB) addMarkDeep(tr, w.fromB, w.toB, schema.marks[ADDED].create({ id }));
				if (w.toA > w.fromA) {
					const mark = schema.marks[REMOVED].create({ id });
					const gone: PMNode[] = [];
					oldDoc.slice(w.fromA, w.toA).content.forEach((node) => gone.push(node.mark(mark.addToSet(node.marks))));
					tr.insert(w.fromB, gone);
				}
			}
		});
	}
	function markAdded(from: number, to: number, id: string): void {
		addMarkDeep(tr, from, to, schema.marks[ADDED].create({ id }));
	}
	for (const r of breaks) edits.push({ at: r.fromB, run: () => writeBreak(tr, oldDoc, r, ownerOf, markAdded) });
	for (const e of edits.sort((x, y) => y.at - x.at)) e.run();
	return tr.doc;
}

/** an inline node that holds content takes the mark on itself instead, as the editor records it */
function addMarkDeep(tr: Transform, from: number, to: number, mark: ReturnType<PMNode['type']['schema']['mark']>): void {
	tr.addMark(from, to, mark);
	const chips: number[] = [];
	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (!node.isInline || node.isText || pos < from || pos + node.nodeSize > to) return true;
		chips.push(pos);
		return false;
	});
	for (const pos of chips) {
		const size = tr.doc.nodeAt(pos)!.nodeSize;
		tr.addNodeMark(pos, mark);
		if (size > 2) tr.removeMark(pos + 1, pos + size - 1, mark.type);
	}
}
