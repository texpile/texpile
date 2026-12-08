// the editor's document from the file and its suggestions: each suggestion's old words put back where they stood,
// parsed once, and the parse's own map saying which words are old and which are new
import { Mark, type Node as PMNode } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import type { RegionParse, RegionParser, Segment, SourceMap } from '../sourceSpans';
import { addedMark, removedMark, suggestionOf, type BlockSuggestion } from './suggestSchema';
import { stripSuggestions } from './suggestStrip';
import { rememberParseMap, type ParseOrigins } from '../parseOrigins';
import { newVersion, oldVersion, type RegionNow, type RegionOld } from './suggestOldVersion';
import { attrsEqualExceptStamps, blockEq } from '../blockPatch';
import { dropEdgeSpaces } from './suggestEdgeSpaces';
import { cutsDelimiter, marksOnChips, splitSelfRendered, wordsAsBytes } from './suggestSelfRendered';
import { asWords, changeOwner } from './suggestInlineDiff';
import { childrenOf, emptyLine, regionsOf, srcRange, type Child, type Region } from './suggestRegions';

export type SuggestionSource = {
	/** the file's text, which the marks are offsets of and the map describes */
	text: string;
	/** where the editor's document sits in the text */
	map: SourceMap;
	/** the stretch of the text the document is */
	body: { from: number; to: number };
	parse: RegionParser;
};

/** top-level nodes `from` to `to` of the editor's document become `nodes` */
export type BlockReplacement = { from: number; to: number; nodes: PMNode[] };

/** `old` and `now`: the old and new versions' blocks as their bytes, for writing them out; null with nothing to show */
export type BuiltSuggestions = {
	replacements: BlockReplacement[];
	hidden: Set<string>;
	old: ParseOrigins | null;
	now: ParseOrigins | null;
};

type Piece = { id: string; kind: 'added' | 'removed'; from: number; to: number };

function topNodes(doc: PMNode): PMNode[] {
	const out: PMNode[] = [];
	doc.forEach((n) => out.push(n));
	return out;
}

function sameNodes(a: readonly PMNode[], b: readonly PMNode[]): boolean {
	return a.length === b.length && a.every((n, i) => blockEq(n, b[i]));
}

function wordNodes(n: PMNode): PMNode[] {
	const out: PMNode[] = [];
	n.forEach((c) => {
		const last = out[out.length - 1];
		if (c.isText && last?.isText && last.sameMarkup(c)) out[out.length - 1] = c.type.schema.text(last.text! + c.text!, c.marks);
		else if (!(c.isText && !c.text!.trim())) out.push(c);
	});
	return out;
}

// the old version as drawn may lose a space at a break the suggestion took out, which nobody sees
function sameWords(a: PMNode, b: PMNode): boolean {
	const markup = a.type === b.type && Mark.sameSet(a.marks, b.marks) && attrsEqualExceptStamps(a.attrs, b.attrs);
	if (a.isText || b.isText) return a.isText && b.isText && a.text!.replace(/\s/g, '') === b.text!.replace(/\s/g, '') && markup;
	if (!markup) return false;
	const x = wordNodes(a);
	const y = wordNodes(b);
	return x.length === y.length && x.every((n, i) => sameWords(n, y[i]));
}

function sameWordsAll(a: readonly PMNode[], b: readonly PMNode[]): boolean {
	return a.length === b.length && a.every((n, i) => sameWords(n, b[i]));
}

/** the same blocks and the same suggestions in them, read as words: spaces and empty lines aside */
export function sameShownBlocks(a: PMNode[], b: PMNode[]): boolean {
	return sameWordsAll(writtenOf(a), writtenOf(b));
}

/** the pieces a leaf's bytes fall in; null when a leaf that stands for its bytes whole is cut by a piece's edge */
function overlaps(s: Segment, pieces: Piece[], merged: string): { piece: Piece; from: number; to: number }[] | null {
	const out: { piece: Piece; from: number; to: number }[] = [];
	// a run of spaces drawn as one: a space more or less in it is the same words
	const space = !/\S/.test(merged.slice(s.srcFrom, s.srcTo));
	for (const p of pieces) {
		const a = Math.max(s.srcFrom, p.from);
		const b = Math.min(s.srcTo, p.to);
		if (b <= a) continue;
		if (s.kind !== 'text' && (a > s.srcFrom || b < s.srcTo)) {
			if (space) continue;
			return null;
		}
		out.push({ piece: p, from: a, to: b });
	}
	return out;
}

function setSuggest(tr: Transform, pos: number, change: BlockSuggestion): void {
	const node = tr.doc.nodeAt(pos);
	if (!node) return;
	tr.setNodeAttribute(pos, 'suggest', { ...(suggestionOf(node) ?? {}), ...change });
}

const BREAK = /\n[ \t]*\n/;

// a gap's bytes as one version has them: without the other version's pieces
function bytesWithout(merged: string, gap: { srcFrom: number; srcTo: number }, pieces: Piece[], kind: Piece['kind']): string {
	let out = '';
	for (let i = gap.srcFrom; i < gap.srcTo; i++) if (!pieces.some((p) => p.kind === kind && p.from <= i && i < p.to)) out += merged[i];
	return out;
}

/** the merged parse with every piece marked; null where a piece cuts through something drawn whole */
function marked(doc: PMNode, map: SourceMap, pieces: Piece[], merged: string): PMNode | null {
	const schema = doc.type.schema;
	const tr = new Transform(doc);
	function inside(s: { srcFrom: number; srcTo: number }, kind: Piece['kind']): Piece | undefined {
		return pieces.find((p) => p.kind === kind && p.from <= s.srcFrom && s.srcTo <= p.to && s.srcTo > s.srcFrom);
	}
	const blocks = [...map.blocks, ...(map.inner ?? [])];
	const whole = new Map<number, Piece['kind']>();
	// a block taken out or put in whole says so for everything in it, as the editor's own edit leaves it
	const wholeAt: { from: number; to: number }[] = [];
	function within(from: number, to: number): boolean {
		return wholeAt.some((w) => w.from <= from && to <= w.to);
	}
	for (const b of blocks) {
		const p = inside(b, 'removed') ?? inside(b, 'added');
		if (!p || within(b.pmFrom, b.pmTo)) continue;
		wholeAt.push({ from: b.pmFrom, to: b.pmTo });
		doc.nodesBetween(b.pmFrom, b.pmTo, (node, pos) => {
			if (pos < b.pmFrom || pos + node.nodeSize > b.pmTo) return true;
			if (!node.isBlock) return false;
			setSuggest(tr, pos, p.kind === 'removed' ? { removed: p.id } : { added: p.id });
			whole.set(pos, p.kind);
			return false;
		});
	}
	for (const leaf of map.leaves) {
		if (within(leaf.pmFrom, leaf.pmTo)) continue;
		const words = leaf.kind === 'sub' ? wordsAsBytes(doc, leaf, merged) : null;
		const s = words ?? leaf;
		const hits = overlaps(s, pieces, merged);
		if (!hits || (words && cutsDelimiter(leaf, words, pieces))) return null;
		for (const h of hits) {
			const from = s.kind === 'text' ? s.pmFrom + (h.from - s.srcFrom) : s.pmFrom;
			const to = s.kind === 'text' ? s.pmFrom + (h.to - s.srcFrom) : s.pmTo;
			const mark = h.piece.kind === 'removed' ? removedMark(schema, h.piece.id) : addedMark(schema, h.piece.id);
			tr.addMark(from, to, mark);
		}
	}
	dropEdgeSpaces(tr);
	// a break between two top-level textblocks that only the old or only the new text has; blocks of
	// one version between them part them in that version
	const top = [...map.blocks].sort((a, b) => a.pmFrom - b.pmFrom);
	let prev = -1;
	let parted = { was: false, now: false };
	for (let i = 0; i < top.length; i++) {
		const node = doc.nodeAt(top[i].pmFrom);
		const kind = whole.get(top[i].pmFrom);
		if (kind && prev >= 0) {
			if (kind === 'removed') parted.was = true;
			else parted.now = true;
			continue;
		}
		const first = prev;
		prev = node?.isTextblock && !kind ? i : -1;
		const between = parted;
		parted = { was: false, now: false };
		if (first < 0 || prev < 0) continue;
		const before = doc.nodeAt(top[first].pmFrom)!;
		const gap = { srcFrom: top[first].srcTo, srcTo: top[i].srcFrom };
		const touching = pieces.filter((p) => p.from < gap.srcTo && p.to > gap.srcFrom);
		if (touching.length === 0) continue;
		const was = between.was || BREAK.test(bytesWithout(merged, gap, touching, 'added'));
		const now = between.now || BREAK.test(bytesWithout(merged, gap, touching, 'removed'));
		if (was === now) continue;
		const at = tr.mapping.map(top[first].pmFrom);
		const id = touching[0].id;
		setSuggest(tr, at, was ? { joined: id } : { split: id });
		// the space the joined version has between the two blocks' words, kept as words of its own
		const joinedBytes = bytesWithout(merged, gap, touching, was ? 'removed' : 'added');
		const lastText = before.lastChild?.isText ? before.lastChild.text! : '';
		if (/^[ \t\n]*$/.test(joinedBytes) && /\S/.test(lastText.slice(-1)) && / |\t|\n/.test(joinedBytes)) {
			const end = tr.mapping.map(top[first].pmFrom + before.nodeSize) - 1;
			tr.insert(end, schema.text(' ', [was ? addedMark(schema, id) : removedMark(schema, id)]));
		}
	}
	splitSelfRendered(tr);
	marksOnChips(tr);
	return tr.doc;
}

/** the old blocks that differ, taken out, then the new ones, put in: the region shown whole */
function asBlocks(oldNodes: PMNode[], newNodes: PMNode[], id: string): PMNode[] {
	let head = 0;
	while (head < oldNodes.length && head < newNodes.length && blockEq(oldNodes[head], newNodes[head])) head++;
	let tail = 0;
	while (
		tail < oldNodes.length - head &&
		tail < newNodes.length - head &&
		blockEq(oldNodes[oldNodes.length - 1 - tail], newNodes[newNodes.length - 1 - tail])
	)
		tail++;
	const was = oldNodes
		.slice(head, oldNodes.length - tail)
		.map((n) => n.type.create({ ...n.attrs, suggest: { removed: id } }, n.content, n.marks));
	const now = newNodes
		.slice(head, newNodes.length - tail)
		.map((n) => n.type.create({ ...n.attrs, suggest: { added: id } }, n.content, n.marks));
	return [...newNodes.slice(0, head), ...was, ...now, ...newNodes.slice(newNodes.length - tail)];
}

function writtenOf(nodes: PMNode[]): PMNode[] {
	return nodes.filter((n) => !emptyLine(n));
}

/** `nodes` with the empty lines of `current` back where they stood among the blocks that write something */
function keepEmptyLines(current: PMNode[], nodes: PMNode[]): PMNode[] {
	if (!current.some(emptyLine)) return nodes;
	const built = nodes.filter((n) => !emptyLine(n));
	const out: PMNode[] = [];
	let k = 0;
	const lastWritten = current.findLastIndex((n) => !emptyLine(n));
	current.forEach((n, i) => {
		if (emptyLine(n)) out.push(n);
		else if (i === lastWritten) out.push(...built.slice(k));
		else if (k < built.length) out.push(built[k++]);
	});
	if (lastWritten < 0) out.unshift(...built);
	return out;
}

/** a region's text parsed on its own, with the file's bytes between it and the blocks written beside it */
function regionNowOf(
	kids: Child[],
	region: Region,
	range: { from: number; to: number },
	source: SuggestionSource,
	fresh: RegionParse
): RegionNow {
	const now = source.text.slice(range.from, range.to);
	const parse = rememberParseMap(fresh.doc, fresh.map, { text: now, from: 0, to: now.length });
	const before = kids.slice(0, region.first).findLast((k) => k.src)?.src?.srcTo ?? (region.first === 0 ? source.body.from : null);
	const after = region.last === kids.length - 1 ? source.body.to : kids[region.last + 1]?.src?.srcFrom;
	const lead = parse.origins[0]?.pre ?? null;
	return {
		parse,
		from: range.from,
		pre: before !== null && before <= range.from && lead !== null ? source.text.slice(before, range.from) + lead : null,
		post: after !== undefined && after >= range.to && parse.tail !== null ? parse.tail + source.text.slice(range.to, after) : null
	};
}

/** the blocks a region is drawn as, given the file's text and the suggestions in it */
function regionNodes(
	kids: Child[],
	region: Region,
	source: SuggestionSource,
	hidden: Set<string>
): { nodes: PMNode[]; old?: RegionOld; now?: RegionNow } {
	const current = kids.slice(region.first, region.last + 1).map((k) => k.node);
	const own = topNodes(stripSuggestions(kidsDoc(current)).doc);
	// a body that writes nothing (all of it taken out) is drawn whole
	const placed = srcRange(kids, region.first, region.last) ?? (kids.every((k) => !k.src) ? source.body : null);
	// a region that reaches an end of the document reaches that end of its text too
	const range = placed && {
		from: region.first === 0 ? Math.min(placed.from, source.body.from) : placed.from,
		to: region.last === kids.length - 1 ? Math.max(placed.to, source.body.to) : placed.to
	};
	// one outside the blocks (in the preamble) stays undrawn, the rest are drawn
	const marks = [...region.marks]
		.sort((a, b) => a.from - b.from || a.to - b.to)
		.filter((m) => {
			if (range && m.from >= range.from && m.to <= range.to) return true;
			hidden.add(m.id);
			return false;
		});
	if (!range) return { nodes: own };
	const { text, parse } = source;
	const now = text.slice(range.from, range.to);
	const fresh = parse(now);
	const regionNow = regionNowOf(kids, region, range, source, fresh);
	// the file says what the blocks are: an editor's own reading of them that differs gives way
	const plain = sameNodes(writtenOf(topNodes(fresh.doc)), writtenOf(own)) ? own : topNodes(fresh.doc);
	if (marks.length === 0) return { nodes: plain, now: regionNow };
	let merged = '';
	let old = '';
	let at = range.from;
	const pieces: Piece[] = [];
	for (const m of marks) {
		if (m.from < at) {
			hidden.add(m.id);
			continue;
		}
		merged += text.slice(at, m.from);
		old += text.slice(at, m.from);
		if (m.restore) pieces.push({ id: m.id, kind: 'removed', from: merged.length, to: merged.length + m.restore.length });
		merged += m.restore;
		old += m.restore;
		if (m.to > m.from) pieces.push({ id: m.id, kind: 'added', from: merged.length, to: merged.length + (m.to - m.from) });
		merged += text.slice(m.from, m.to);
		at = m.to;
	}
	merged += text.slice(at, range.to);
	old += text.slice(at, range.to);
	const was = parse(old);
	const before = topNodes(was.doc);
	const regionOld = { parse: rememberParseMap(was.doc, was.map, { text: old, from: 0, to: old.length }), from: range.from };
	const both = parse(merged);
	const shown = marked(both.doc, both.map, pieces, merged);
	if (
		shown &&
		sameWordsAll(writtenOf(topNodes(stripSuggestions(shown, 'new').doc)), writtenOf(plain)) &&
		sameWordsAll(topNodes(stripSuggestions(shown, 'old').doc), before)
	)
		return { nodes: topNodes(shown), old: regionOld, now: regionNow };
	const words = asWords(writtenOf(before), writtenOf(plain), (removed, added) => changeOwner(marks, text, removed, added));
	if (
		words &&
		sameWordsAll(writtenOf(topNodes(stripSuggestions(kidsDoc(words), 'new').doc)), writtenOf(plain)) &&
		sameWordsAll(writtenOf(topNodes(stripSuggestions(kidsDoc(words), 'old').doc)), writtenOf(before))
	)
		return { nodes: words, old: regionOld, now: regionNow };
	if (import.meta.env.DEV) console.warn('suggestions: a region is drawn whole', marks.map((m) => m.id).join(' '));
	return { nodes: asBlocks(writtenOf(before), writtenOf(plain), marks[0].id), old: regionOld, now: regionNow };
}

function kidsDoc(nodes: PMNode[]): PMNode {
	return nodes[0].type.schema.topNodeType.create(null, nodes);
}

/** where the editor's document differs from the one the file and its suggestions make, and with what */
export function buildSuggestions(doc: PMNode, marks: SuggestionMark[], source: SuggestionSource): BuiltSuggestions {
	const hidden = new Set<string>();
	const replacements: BlockReplacement[] = [];
	const kids = childrenOf(doc, source.map);
	const live = marks.filter((m) => {
		const inBody = m.from >= source.body.from && m.to <= source.body.to;
		if (inBody && m.to >= m.from && source.text.slice(m.from, m.to) === m.anchor.quote) return true;
		hidden.add(m.id);
		return false;
	});
	const regions = regionsOf(kids, live, hidden);
	const built: { old?: RegionOld; now?: RegionNow }[] = [];
	for (const region of regions) {
		const drawn = regionNodes(kids, region, source, hidden);
		const nodes = keepEmptyLines(
			kids.slice(region.first, region.last + 1).map((k) => k.node),
			drawn.nodes
		);
		built.push(drawn);
		const current = kids.slice(region.first, region.last + 1).map((k) => k.node);
		// a block kept as it is keeps its parse's stamps: an item beside a rebuilt one has to name the same list
		let head = 0;
		while (head < current.length && head < nodes.length && current[head].eq(nodes[head])) head++;
		let tail = 0;
		while (
			tail < current.length - head &&
			tail < nodes.length - head &&
			current[current.length - 1 - tail].eq(nodes[nodes.length - 1 - tail])
		)
			tail++;
		if (head === current.length && head === nodes.length) continue;
		const firstKid = kids[region.first + head];
		const lastKid = kids[region.last - tail];
		const from = head < current.length ? firstKid.pos : kids[region.last].pos + kids[region.last].node.nodeSize;
		const to = head < current.length - tail ? lastKid.pos + lastKid.node.nodeSize : from;
		replacements.push({ from, to, nodes: nodes.slice(head, nodes.length - tail) });
	}
	const shown = live.filter((m) => !hidden.has(m.id));
	return {
		replacements,
		hidden,
		old: shown.length
			? oldVersion(
					doc,
					kids,
					regions.map((r, i) => ({ ...r, old: built[i].old })),
					shown
				)
			: null,
		now: replacements.length
			? newVersion(
					doc,
					kids,
					regions.map((r, i) => ({ ...r, now: built[i].now }))
				)
			: null
	};
}
