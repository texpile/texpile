// the editor's document for a file with suggestions: the new version with the old one's words put back beside it, flagged
import { ChangeSet, simplifyChanges } from 'prosemirror-changeset';
import { StepMap, Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { buildChangesForInts } from '$lib/diff/lcs/diff';
import { changeTokens } from '../../diff/changeTokens';
import { sharedWordsGivenBack, type DiffRange } from '../../diff/sharedWords';
import { selfRenderedAround, isSelfRendered } from '../../diff/selfRendered';
import { ADDED, REMOVED } from '../suggestSchema';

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

/** where blocks differ, as ranges of both docs, down through containers of one kind: identical blocks never reach
 *  the diff, which gives up past 5000 changed tokens and marks the whole range */
function blockSteps(oldDoc: PMNode, newDoc: PMNode): StepMap[] {
	const keys = new Map<string, number>();
	function keyOf(n: PMNode): number {
		const k = JSON.stringify(n.toJSON());
		let id = keys.get(k);
		if (id === undefined) keys.set(k, (id = keys.size + 1));
		return id;
	}
	const ranges: number[] = [];
	function align(a: PMNode, b: PMNode, aStart: number, bStart: number): void {
		const ia = new Int32Array(a.childCount);
		const ib = new Int32Array(b.childCount);
		a.forEach((c, _o, i) => (ia[i] = keyOf(c)));
		b.forEach((c, _o, i) => (ib[i] = keyOf(c)));
		const sa = starts(a, aStart);
		const sb = starts(b, bStart);
		for (let c = buildChangesForInts(ia, ib); c; c = c.link) {
			if (c.deleted === 1 && c.inserted === 1 && descends(a.child(c.line0), b.child(c.line1))) {
				align(a.child(c.line0), b.child(c.line1), sa[c.line0] + 1, sb[c.line1] + 1);
				continue;
			}
			ranges.push(sa[c.line0], sa[c.line0 + c.deleted] - sa[c.line0], sb[c.line1 + c.inserted] - sb[c.line1]);
		}
	}
	align(oldDoc, newDoc, 0, 0);
	// one map per range, each over the doc the ones before it made: changeset reads a map of several ranges wrong
	const maps: StepMap[] = [];
	let shift = 0;
	for (let i = 0; i < ranges.length; i += 3) {
		maps.push(new StepMap([ranges[i] + shift, ranges[i + 1], ranges[i + 2]]));
		shift += ranges[i + 2] - ranges[i + 1];
	}
	return maps;
}

function starts(node: PMNode, start: number): number[] {
	const out: number[] = [];
	node.forEach((_c, offset) => out.push(start + offset));
	out.push(start + node.content.size);
	return out;
}

/** what changed between the old and new docs, in words */
export function versionChanges(oldDoc: PMNode, newDoc: PMNode): DiffRange[] {
	if (oldDoc.eq(newDoc)) return [];
	const set = ChangeSet.create(oldDoc, undefined, changeTokens).addSteps(newDoc, blockSteps(oldDoc, newDoc), null);
	return sharedWordsGivenBack(simplifyChanges(set.changes, newDoc), oldDoc, newDoc);
}

/** a change inside a formula or a raw chip takes the whole of it */
function widenToSelfRendered(c: DiffRange, oldDoc: PMNode, newDoc: PMNode): DiffRange {
	const a = selfRenderedAround(oldDoc, c.fromA, c.toA) ?? selfRenderedAround(oldDoc, c.toA, c.toA);
	const b = selfRenderedAround(newDoc, c.fromB, c.toB) ?? selfRenderedAround(newDoc, c.toB, c.toB);
	return {
		fromA: Math.min(c.fromA, a?.from ?? c.fromA),
		toA: Math.max(c.toA, a?.to ?? c.toA),
		fromB: Math.min(c.fromB, b?.from ?? c.fromB),
		toB: Math.max(c.toB, b?.to ?? c.toB)
	};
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

// tables and formulas are shown whole: their parts are no units a writer reads
const WHOLE = /table|tabular|math|equation|figure/;

function descends(a: PMNode, b: PMNode): boolean {
	return a.sameMarkup(b) && !a.isTextblock && !a.isLeaf && !isSelfRendered(a) && !WHOLE.test(a.type.name);
}

/** the level a change sits at: words in one textblock, or a run of blocks of one container */
function placeChange(c: DiffRange, oldDoc: PMNode, newDoc: PMNode): WordRun | BlockRun {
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
			aStart = childStart(a, aStart, a0) + 1;
			bStart = childStart(b, bStart, b0) + 1;
			a = a.child(a0);
			b = b.child(b0);
			continue;
		}
		const aFrom = childStart(a, aStart, a0);
		const bFrom = childStart(b, bStart, b0);
		return { depth, at: bStart, a0, a1, b0, b1, aFrom, aTo: childStart(a, aStart, a1), bFrom, bTo: childStart(b, bStart, b1) };
	}
}

function isBlockRun(r: WordRun | BlockRun): r is BlockRun {
	return 'a0' in r;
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

/** the new doc with the old version's words and blocks beside it: old flagged removed, new flagged added */
export function mergeVersions(oldDoc: PMNode, newDoc: PMNode, idOf: (n: number) => string = (n) => `s${n}`): PMNode {
	const changes = versionChanges(oldDoc, newDoc).map((c) => widenToSelfRendered(c, oldDoc, newDoc));
	const placed = changes.map((c) => placeChange(c, oldDoc, newDoc));
	const blocks = joinRuns(placed.filter(isBlockRun));
	const words = placed
		.filter((p): p is WordRun => !isBlockRun(p))
		.filter((w) => !blocks.some((r) => w.fromB >= r.bFrom && w.toB <= r.bTo && r.bTo > r.bFrom));
	const schema = newDoc.type.schema;
	type Edit = { at: number; run: () => void };
	const edits: Edit[] = [];
	const tr = new Transform(newDoc);
	let n = 0;
	for (const r of blocks) {
		const id = idOf(n++);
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
		const id = idOf(n++);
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
	for (const e of edits.sort((x, y) => y.at - x.at)) e.run();
	return tr.doc;
}

/** an inline node that holds content takes the mark on itself as well */
function addMarkDeep(tr: Transform, from: number, to: number, mark: ReturnType<PMNode['type']['schema']['mark']>): void {
	tr.addMark(from, to, mark);
	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (node.isInline && !node.isText && pos >= from && pos + node.nodeSize <= to) tr.addNodeMark(pos, mark);
		return true;
	});
}
