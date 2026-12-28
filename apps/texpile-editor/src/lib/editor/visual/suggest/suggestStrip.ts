// the document as the file has it (new) or as it was before the suggestions (old)
import type { Node as PMNode } from 'prosemirror-model';
import { Mapping, StepMap, Transform, type Mappable, type MapResult } from 'prosemirror-transform';
import { adoptParse, parseOf, type ParseOrigins } from '../parseOrigins';

// the old version's bytes, by the parse of the editor's document they were put together for
const oldParses = new WeakMap<ParseOrigins, ParseOrigins>();

export function rememberOldVersion(parse: ParseOrigins, old: ParseOrigins | null): void {
	if (old) oldParses.set(parse, old);
	else oldParses.delete(parse);
}

/** the same text parsed again: the old version is still the one `was` had */
export function carryOldVersion(was: ParseOrigins, now: ParseOrigins): void {
	oldParses.set(now, oldParses.get(was) ?? was);
}
import type { Segment, SourceMap } from '../sourceSpans';
import { ADDED, REMOVED, suggestionMarkOf, suggestionOf, type BlockSuggestion } from './suggestSchema';

export type SuggestionVersion = 'new' | 'old';

/** `mapping` takes a position of the editor's document to the stripped one */
export type StrippedDoc = { doc: PMNode; mapping: Mapping | null };

const holds = new WeakMap<PMNode, boolean>();

/** whether a block has any suggestion in it */
export function holdsSuggestions(block: PMNode): boolean {
	let known = holds.get(block);
	if (known !== undefined) return known;
	known = !!suggestionOf(block);
	if (!known)
		block.descendants((node) => {
			if (known) return false;
			if (node.isText) known = node.marks.some((m) => m.type.name === ADDED || m.type.name === REMOVED);
			else if (suggestionOf(node) || node.marks.some((m) => m.type.name === ADDED || m.type.name === REMOVED)) known = true;
			return !known;
		});
	holds.set(block, known);
	return known;
}

export function docHoldsSuggestions(doc: PMNode): boolean {
	for (let i = 0; i < doc.childCount; i++) if (holdsSuggestions(doc.child(i))) return true;
	return false;
}

type Cut = { from: number; to: number };

function nextTextblockStart(doc: PMNode, from: number): number | null {
	let found: number | null = null;
	doc.nodesBetween(from, doc.content.size, (node, pos) => {
		if (found !== null) return false;
		if (pos < from) return true;
		if (node.isTextblock) found = pos + 1;
		return found === null;
	});
	return found;
}

function allGone(block: PMNode, gone: string, only?: string): boolean {
	let all = true;
	block.forEach((c) => {
		if (!c.marks.some((m) => m.type.name === gone && (!only || m.attrs.id === only))) all = false;
	});
	return all;
}

/** a block's suggestion, or only the part of it that is `only`'s */
function ownSuggestion(node: PMNode, only?: string): BlockSuggestion | null {
	const s = suggestionOf(node);
	if (!s || !only) return s;
	const own = Object.fromEntries(Object.entries(s).filter(([k, v]) => k !== 'was' && v === only));
	return Object.keys(own).length ? own : null;
}

/** what goes from one version: the other's words and blocks, and the breaks it does not have; with `only`, of that
 *  suggestion alone */
export function cutsOf(
	doc: PMNode,
	version: SuggestionVersion,
	only?: string
): { cuts: Cut[]; joins: number[]; flagged: number[]; spans: Cut[] } {
	const gone = version === 'new' ? REMOVED : ADDED;
	const cuts: Cut[] = [];
	const joins: number[] = [];
	const flagged: number[] = [];
	const spans: Cut[] = [];
	doc.forEach((block, offset) => {
		if (!holdsSuggestions(block)) return;
		spans.push({ from: offset, to: offset + block.nodeSize });
		doc.nodesBetween(offset, offset + block.nodeSize, (node, pos) => {
			const s = ownSuggestion(node, only);
			if (s) flagged.push(pos);
			if (s && (version === 'new' ? s.removed : s.added)) {
				cuts.push({ from: pos, to: pos + node.nodeSize });
				return false;
			}
			if (s && (version === 'new' ? s.joined : s.split)) joins.push(pos + node.nodeSize);
			// a textblock of nothing but the other version's words is no block in this one
			if (
				node.isTextblock &&
				node.childCount &&
				allGone(node, gone, only) &&
				doc.resolve(pos).parent.childCount > 1 &&
				!(s && (version === 'new' ? s.joined : s.split))
			) {
				cuts.push({ from: pos, to: pos + node.nodeSize });
				return false;
			}
			// a chip whose words are all the other version's is the other version's whole
			const goneMark = node.marks.some((m) => m.type.name === gone && (!only || m.attrs.id === only));
			if (node.isInline && (goneMark || (!node.isText && node.childCount > 0 && allGone(node, gone, only)))) {
				const last = cuts[cuts.length - 1];
				if (last && last.to === pos) last.to = pos + node.nodeSize;
				else cuts.push({ from: pos, to: pos + node.nodeSize });
				return false;
			}
			return true;
		});
	});
	return { cuts, joins, flagged, spans };
}

type StrippedBlock = { nodes: PMNode[]; maps: StepMap[]; joins: boolean };
const blockVersions = { new: new WeakMap<PMNode, StrippedBlock>(), old: new WeakMap<PMNode, StrippedBlock>() };

// one block on its own, as a document of one block: its positions are the block's own from 0
function stripBlock(block: PMNode, version: SuggestionVersion): StrippedBlock {
	let known = blockVersions[version].get(block);
	if (known) return known;
	const one = block.type.schema.topNodeType.create(null, block);
	const found = cutsOf(one, version);
	const tr = stripCuts(one, version, { ...found, joins: [] });
	const nodes: PMNode[] = [];
	tr.doc.forEach((n) => nodes.push(n));
	known = { nodes, maps: tr.mapping.maps as StepMap[], joins: found.joins.length > 0 };
	blockVersions[version].set(block, known);
	return known;
}

// the other version's block, or a textblock of nothing but its words
function goneWhole(block: PMNode, version: SuggestionVersion, siblings: boolean): boolean {
	const s = suggestionOf(block);
	if (s && (version === 'new' ? s.removed : s.added)) return true;
	if (s && (version === 'new' ? s.joined : s.split)) return false;
	return block.isTextblock && block.childCount > 0 && siblings && allGone(block, version === 'new' ? REMOVED : ADDED);
}

function shifted(map: StepMap, by: number): StepMap {
	const ranges: number[] = [];
	map.forEach((oldStart, oldEnd, newStart, newEnd) => ranges.push(oldStart + by, oldEnd - oldStart, newEnd - newStart));
	return new StepMap(ranges);
}

/** the editor's document as one version of the file; the same node when it holds no suggestion. Block by block, each
 *  block's version kept while the block is the same node */
export function stripSuggestions(doc: PMNode, version: SuggestionVersion = 'new'): StrippedDoc {
	const nodes: PMNode[] = [];
	const mapping = new Mapping();
	let shift = 0;
	let changed = false;
	let joined = false;
	doc.forEach((block, offset) => {
		if (joined) return;
		if (!holdsSuggestions(block)) {
			nodes.push(block);
			return;
		}
		if (goneWhole(block, version, doc.childCount > 1)) {
			changed = true;
			mapping.appendMap(new StepMap([offset + shift, block.nodeSize, 0]));
			shift -= block.nodeSize;
			return;
		}
		const r = stripBlock(block, version);
		// a break taken out reaches the next block: the document is stripped whole
		if (r.joins) {
			joined = true;
			return;
		}
		changed = true;
		for (const m of r.maps) mapping.appendMap(shifted(m, offset + shift));
		for (const n of r.nodes) shift += n.nodeSize;
		shift -= block.nodeSize;
		nodes.push(...r.nodes);
	});
	if (joined) return stripWhole(doc, version);
	if (!changed) return { doc, mapping: null };
	const out = doc.type.create(doc.attrs, nodes, doc.marks);
	const parse = parseOf(doc);
	const own = parse && version === 'old' ? (oldParses.get(parse) ?? parse) : parse;
	if (own) adoptParse(out, own);
	return { doc: out, mapping };
}

function stripWhole(doc: PMNode, version: SuggestionVersion): StrippedDoc {
	const found = cutsOf(doc, version);
	if (found.spans.length === 0) return { doc, mapping: null };
	const tr = stripCuts(doc, version, found);
	const parse = parseOf(doc);
	const own = parse && version === 'old' ? (oldParses.get(parse) ?? parse) : parse;
	if (own) adoptParse(tr.doc, own);
	return { doc: tr.doc, mapping: tr.mapping };
}

export function stripCuts(
	doc: PMNode,
	version: SuggestionVersion,
	{ cuts, joins, flagged, spans }: ReturnType<typeof cutsOf>,
	only?: string
): Transform {
	const schema = doc.type.schema;
	const tr = new Transform(doc);
	for (const pos of flagged) {
		const s = suggestionOf(doc.nodeAt(pos)!);
		const was = version === 'old' && !only ? s?.was : undefined;
		// attribute steps one by one: a markup step would make the mapping back a full inversion
		for (const [name, value] of Object.entries(was ?? {})) tr.setNodeAttribute(pos, name, value);
		const rest = only && s ? Object.fromEntries(Object.entries(s).filter(([, v]) => v !== only)) : {};
		tr.setNodeAttribute(pos, 'suggest', Object.keys(rest).length ? rest : null);
	}
	for (const s of spans) {
		for (const type of [schema.marks[ADDED], schema.marks[REMOVED]]) tr.removeMark(s.from, s.to, only ? type.create({ id: only }) : type);
		// removeMark leaves the mark on an inline node that holds content (a ref chip read whole)
		tr.doc.nodesBetween(s.from, s.to, (node, pos) => {
			if (node.isText || !node.isInline) return true;
			for (const m of node.marks) if (suggestionMarkOf([m]) && (!only || m.attrs.id === only)) tr.removeNodeMark(pos, m);
			return true;
		});
	}
	// whole blocks go first, so a break taken out joins the blocks either side of them
	const blocks = cuts.filter((c) => doc.nodeAt(c.from)?.isBlock);
	const words = cuts.filter((c) => !doc.nodeAt(c.from)?.isBlock);
	for (const c of [...blocks].reverse()) tr.delete(tr.mapping.map(c.from, 1), tr.mapping.map(c.to, -1));
	for (const at of [...joins].reverse()) {
		const end = tr.mapping.map(at, -1) - 1;
		const next = nextTextblockStart(tr.doc, end + 1);
		if (next !== null && tr.doc.resolve(end).parent.isTextblock) tr.delete(end, next);
	}
	for (const c of [...words].reverse()) {
		const from = tr.mapping.map(c.from, 1);
		const to = tr.mapping.map(c.to, -1);
		if (to > from) tr.delete(from, to);
	}
	return tr;
}

function mapSpan(s: Segment, back: BackMap): Segment {
	const pmFrom = back.map(s.pmFrom, 1);
	return { ...s, pmFrom, pmTo: Math.max(pmFrom, back.map(s.pmTo, -1)) };
}

// a run of text the cut words sat inside is two runs in the editor, either side of them
function mapLeaf(s: Segment, back: BackMap, gaps: number[], out: Segment[]): void {
	const mapped = mapSpan(s, back);
	if (s.kind !== 'text' || mapped.pmTo - mapped.pmFrom === s.pmTo - s.pmFrom) {
		out.push(mapped);
		return;
	}
	let start = s.pmFrom;
	for (let i = firstAbove(gaps, s.pmFrom); i < gaps.length && gaps[i] < s.pmTo; i++) {
		pushRun(s, back, start, gaps[i], out);
		start = gaps[i];
	}
	pushRun(s, back, start, s.pmTo, out);
}

function pushRun(s: Segment, back: BackMap, from: number, to: number, out: Segment[]): void {
	const src = s.srcFrom + (from - s.pmFrom);
	out.push({ ...s, pmFrom: back.map(from, 1), pmTo: back.map(to, -1), srcFrom: src, srcTo: src + (to - from) });
}

function firstAbove(sorted: number[], at: number): number {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (sorted[mid] <= at) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

/** a stripped position back in the editor's document; the cut content sits at gaps of the stripped one */
type BackMap = { map(pos: number, assoc?: number): number };

/** strip only deletes, so the way back is the cut sizes summed before a position: a binary search, where a Mapping
 *  walks every step for every leaf */
function backMapOf(mapping: Mapping): { back: BackMap; gaps: number[] } {
	const cut = new Map<number, number>();
	let inserts = false;
	mapping.maps.forEach((map, i) => {
		map.forEach((oldStart, oldEnd, newStart, newEnd) => {
			if (newEnd > newStart) inserts = true;
			if (oldEnd > oldStart) {
				const at = mapping.slice(i + 1).map(newStart, -1);
				cut.set(at, (cut.get(at) ?? 0) + oldEnd - oldStart);
			}
		});
	});
	const gaps = [...cut.keys()].sort((x, y) => x - y);
	if (inserts) return { back: mapping.invert(), gaps };
	const before: number[] = [0];
	for (const g of gaps) before.push(before[before.length - 1] + cut.get(g)!);
	return {
		gaps,
		back: {
			map(pos, assoc = 1) {
				const i = firstAbove(gaps, pos - 1);
				const atGap = gaps[i] === pos;
				return pos + before[i] + (atGap && assoc > 0 ? cut.get(pos)! : 0);
			}
		}
	};
}

/** the stripped document's positions back in the editor's document, for things that map through a Mapping */
export function positionsBack(stripped: StrippedDoc): Mappable | null {
	if (!stripped.mapping) return null;
	const { back } = backMapOf(stripped.mapping);
	return {
		map: (pos, assoc) => back.map(pos, assoc),
		// strip only deletes, so nothing of the stripped document is gone in the editor's
		mapResult: (pos, assoc) =>
			({ pos: back.map(pos, assoc), deleted: false, deletedBefore: false, deletedAfter: false, deletedAcross: false }) as MapResult
	};
}

/** a map of the stripped document's text, as positions of the editor's document */
export function mapToEditor(map: SourceMap, stripped: StrippedDoc): SourceMap {
	if (!stripped.mapping) return map;
	const { back, gaps } = backMapOf(stripped.mapping);
	const leaves: Segment[] = [];
	for (const s of map.leaves) mapLeaf(s, back, gaps, leaves);
	return {
		leaves,
		blocks: map.blocks.map((s) => mapSpan(s, back)),
		...(map.inner ? { inner: map.inner.map((s) => mapSpan(s, back)) } : {})
	};
}

/** the stripped blocks standing for `blocks` of the editor's document */
export function strippedBlocks(doc: PMNode, stripped: StrippedDoc, blocks: ReadonlySet<PMNode>): Set<PMNode> {
	const out = new Set<PMNode>();
	doc.forEach((child, offset) => {
		if (!blocks.has(child)) return;
		const node = stripped.mapping ? stripped.doc.nodeAt(stripped.mapping.map(offset, 1)) : child;
		if (node) out.add(node);
	});
	return out;
}
