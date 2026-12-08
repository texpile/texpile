// the suggestions the document holds, as the log keeps them: where in the file their new words are, and the old words
import type { Node as PMNode } from 'prosemirror-model';
import { indexStartingBy, type Segment, type SourceMap } from '../../sourceSpans';
import { commonEnds } from '$lib/comments/suggestHunks';
import { suggestionSpans } from '../suggestView';
import { suggestionOf } from '../suggestSchema';
import { isSelfRendered } from '../../diff/selfRendered';

/** one version of the file and where the editor's document sits in it */
export type WrittenVersion = { text: string; map: SourceMap };

// a shared stretch is trimmed only at a word's edge, so a word is never cut in two
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

export type DocSuggestion = { id: string; from: number; to: number; restore: string };

// the run that ends at or holds a place (runs never overlap, so the last one starting before it)
function lastEndingBy(leaves: Segment[], pos: number): Segment | null {
	const i = indexStartingBy(leaves, 'pmFrom', pos - 1);
	return i >= 0 ? leaves[i] : null;
}

// the run that holds a place or starts after it
function firstStartingAt(leaves: Segment[], pos: number): Segment | null {
	const i = indexStartingBy(leaves, 'pmFrom', pos);
	if (i >= 0 && leaves[i].pmTo > pos) return leaves[i];
	return leaves[i + 1] ?? null;
}

// the byte at a place of the document: the end of the run before it (or inside it), else the start of the run after it
// a stretch inside one textblock never reads a run of another block: an insertion at a line's end is not the break after
// it (a joined or split break is a place at the line's end, and is that break)
type Line = { start: number; end: number } | undefined;

function offsetBefore(map: SourceMap, pos: number, line: Line): number | null {
	const leaf = lastEndingBy(map.leaves, pos);
	if (leaf && (!line || leaf.pmTo > line.start)) {
		if (leaf.pmTo <= pos) return leaf.srcTo;
		return leaf.kind === 'text' ? leaf.srcFrom + (pos - leaf.pmFrom) : null;
	}
	const next = firstStartingAt(map.leaves, pos);
	return next && (!line || next.pmFrom < line.end) ? next.srcFrom : null;
}

function offsetAfter(map: SourceMap, pos: number, line: Line): number | null {
	const leaf = firstStartingAt(map.leaves, pos);
	if (leaf && (!line || leaf.pmFrom < line.end)) {
		if (leaf.pmFrom >= pos) return leaf.srcFrom;
		return leaf.kind === 'text' ? leaf.srcFrom + (pos - leaf.pmFrom) : null;
	}
	const prev = lastEndingBy(map.leaves, pos);
	return prev && (!line || prev.pmTo > line.start) ? prev.srcTo : null;
}

// the top-level blocks of a version around a stretch of the document, when its runs cannot place it; a version
// without them there has the stretch between its neighbours
function blockBytes(map: SourceMap, from: number, to: number): { from: number; to: number } | null {
	// a stretch takes the blocks it overlaps, a place the blocks either side of it
	const blocks = map.blocks.filter((b) => (from < to ? b.pmTo > from && b.pmFrom < to : b.pmTo >= from && b.pmFrom <= to));
	if (blocks.length) return { from: Math.min(...blocks.map((b) => b.srcFrom)), to: Math.max(...blocks.map((b) => b.srcTo)) };
	const before = map.blocks.findLast((b) => b.pmTo <= from);
	const after = map.blocks.find((b) => b.pmFrom >= to);
	if (!before && !after) return null;
	return { from: before ? before.srcTo : after!.srcFrom, to: after ? after.srcFrom : before!.srcTo };
}

// a version with no blocks at all: its body starts where the other's first block does, the file before it the same
function emptyBody(map: SourceMap, other: SourceMap): { from: number; to: number } | null {
	if (map.blocks.length || !other.blocks.length) return null;
	const at = Math.min(...other.blocks.map((b) => b.srcFrom));
	return { from: at, to: at };
}

/** each suggestion in `doc`, read off the two versions it writes; the ids it holds, whether they wrote anything or not */
export function suggestionsInDoc(doc: PMNode, now: WrittenVersion, was: WrittenVersion): { entries: DocSuggestion[]; ids: Set<string> } {
	const extent = new Map<string, { from: number; to: number }>();
	for (const s of suggestionSpans(doc)) {
		const e = extent.get(s.id);
		extent.set(s.id, e ? { from: Math.min(e.from, s.from), to: Math.max(e.to, s.to) } : { from: s.from, to: s.to });
	}
	const ids = new Set(extent.keys());
	joinNested(extent);
	const lines = new Map<string, Line>();
	const chips = new Map<string, { before: boolean; after: boolean }>();
	const byWords = new Set<string>();
	for (const [id, { from, to }] of extent) {
		doc.nodesBetween(from, to, (node) => {
			if ((node.isInline && !node.isText) || isSelfRendered(node) || suggestionOf(node)) byWords.add(id);
			return !byWords.has(id);
		});
		const $from = doc.resolve(from);
		if (from < to && $from.parent.isTextblock && $from.parent === doc.resolve(to).parent)
			lines.set(id, { start: $from.start(), end: $from.end() });
		chips.set(id, { before: chipAt($from.nodeBefore), after: chipAt(doc.resolve(to).nodeAfter) });
	}
	let wide = new Set<string>();
	let entries = readEntries(extent, lines, chips, now, was, wide, byWords);
	// rejecting every suggestion gives the old version back, or a suggestion is read by its blocks instead
	for (let tries = 0; tries < extent.size; tries++) {
		const off = firstMismatch(now.text, entries, was.text);
		if (off === null) break;
		// a difference away from every suggestion is the writer's, not theirs
		const culprit = entries.find((e) => !wide.has(e.id) && e.oldFrom - 2 <= off && off <= e.oldTo + 2);
		if (!culprit) break;
		wide = new Set([...wide, culprit.id]);
		entries = readEntries(extent, lines, chips, now, was, wide, byWords);
	}
	entries = foldStray(entries, now.text, was.text);
	return { entries: entries.map(({ id, from, to, restore }) => ({ id, from, to, restore })), ids };
}

// the log holds no suggestion inside another: one that starts inside an earlier one joins it
function joinNested(extent: Map<string, { from: number; to: number }>): void {
	let last: { from: number; to: number } | null = null;
	for (const [id, e] of [...extent].sort((x, y) => x[1].from - y[1].from)) {
		if (last && e.from < last.to) {
			last.to = Math.max(last.to, e.to);
			extent.delete(id);
		} else last = e;
	}
}

/** the new text with every entry rejected */
function rejectedText(text: string, entries: ReadEntry[]): string {
	let out = '';
	let at = 0;
	for (const e of entries) {
		out += text.slice(at, e.from) + e.restore;
		at = e.to;
	}
	return out + text.slice(at);
}

/**
 * Bytes the writer changed away from every suggestion (a list written afresh takes a blank line before it) join the
 * nearest one, so rejecting them all still gives the old version back
 */
function foldStray(read: ReadEntry[], text: string, old: string): ReadEntry[] {
	let entries = read;
	for (let tries = 0; tries < 4 && entries.length; tries++) {
		const out = rejectedText(text, entries);
		if (out === old) break;
		const { start, end } = commonEnds(out, old);
		const outTo = out.length - end;
		const near = entries.reduce((a, b) => (distance(b, start, outTo) < distance(a, start, outTo) ? b : a));
		let outFrom = Math.min(start, near.oldFrom);
		let outEnd = Math.max(outTo, near.oldTo);
		const joined = entries.filter((e) => e === near || (e.oldTo > outFrom && e.oldFrom < outEnd));
		outFrom = Math.min(outFrom, ...joined.map((e) => e.oldFrom));
		outEnd = Math.max(outEnd, ...joined.map((e) => e.oldTo));
		const kept = entries.filter((e) => !joined.includes(e));
		const from = newPlace(entries, outFrom, joined[0]);
		const to = newPlace(entries, outEnd, joined[joined.length - 1]);
		const restore = old.slice(outFrom, outEnd - outTo + (old.length - end));
		entries = withOld([...kept, { id: near.id, from, to, restore }]);
	}
	return entries;
}

function chipAt(node: PMNode | null | undefined): boolean {
	return !!node && node.isInline && !node.isText;
}

function distance(e: ReadEntry, from: number, to: number): number {
	return Math.max(e.oldFrom - to, from - e.oldTo, 0);
}

// a place of the rejected text in the new one; `edge` is the entry it starts or ends
function newPlace(entries: ReadEntry[], at: number, edge: ReadEntry): number {
	if (at === edge.oldFrom) return edge.from;
	if (at === edge.oldTo) return edge.to;
	let shift = 0;
	for (const e of entries) if (e.oldTo <= at) shift += e.restore.length - (e.to - e.from);
	return at - shift;
}

function withOld(entries: DocSuggestion[]): ReadEntry[] {
	// a deletion before typing at the same place
	entries.sort((x, y) => x.from - y.from || x.to - y.to);
	let shift = 0;
	return entries.map((e) => {
		const oldFrom = e.from + shift;
		shift += e.restore.length - (e.to - e.from);
		return { ...e, oldFrom, oldTo: oldFrom + e.restore.length };
	});
}

type ReadEntry = DocSuggestion & { oldFrom: number; oldTo: number };

/** where the old version first differs from the new one with every entry rejected; null when it does not */
function firstMismatch(text: string, entries: ReadEntry[], old: string): number | null {
	let out = '';
	let at = 0;
	for (const e of entries) {
		if (e.from < at) return out.length;
		out += text.slice(at, e.from) + e.restore;
		at = e.to;
	}
	out += text.slice(at);
	if (out === old) return null;
	let i = 0;
	while (i < out.length && out[i] === old[i]) i++;
	return i;
}

function readEntries(
	extent: Map<string, { from: number; to: number }>,
	lines: Map<string, Line>,
	chips: Map<string, { before: boolean; after: boolean }>,
	now: WrittenVersion,
	was: WrittenVersion,
	wide: Set<string>,
	byWords: Set<string>
): ReadEntry[] {
	const entries: DocSuggestion[] = [];
	for (const [id, { from, to }] of extent) {
		const line = lines.get(id);
		// beside a formula or chip, a version may place the node or only its text: the byte read is the one on this side
		const chip = chips.get(id);
		const start = chip?.before ? offsetAfter : offsetBefore;
		const end = chip?.after ? offsetBefore : offsetAfter;
		let a = start(now.map, from, line);
		let b = end(now.map, to, line);
		let c = start(was.map, from, line);
		let d = end(was.map, to, line);
		if (wide.has(id) || a === null || b === null || c === null || d === null || b < a || d < c) {
			const o = blockBytes(was.map, from, to);
			const n = blockBytes(now.map, from, to) ?? emptyBody(now.map, was.map);
			if (!n || !o) continue;
			[a, b, c, d] = [n.from, n.to, o.from, o.to];
		}
		// the serializer drops spaces a version leaves at a block's edge: the spaces beside the change go with it, except
		// past the line's own edge, where they are the break to the next block
		if (!line || from > line.start) {
			while (a > 0 && SPACE.test(now.text[a - 1])) a--;
			while (c > 0 && SPACE.test(was.text[c - 1])) c--;
		}
		if (!line || to < line.end) {
			while (b < now.text.length && SPACE.test(now.text[b])) b++;
			while (d < was.text.length && SPACE.test(was.text[d])) d++;
		}
		// the spaces both versions share at either end belong to neither; words the editor marked stay as marked, as typing
		// over a selection is old struck and new added, except where the mark is on a whole node (a formula, a chip, a block
		// joined or split), which is read by the words that changed
		const old = was.text.slice(c, d);
		const fresh = now.text.slice(a, b);
		const shared = wide.has(id) || byWords.has(id) ? () => true : (ch: string) => SPACE.test(ch);
		let head = 0;
		while (head < old.length && head < fresh.length && old[head] === fresh[head] && shared(old[head])) head++;
		while (head > 0 && WORD.test(old[head - 1]) && (WORD.test(old[head] ?? '') || WORD.test(fresh[head] ?? ''))) head--;
		let tail = 0;
		while (
			tail < old.length - head &&
			tail < fresh.length - head &&
			old[old.length - 1 - tail] === fresh[fresh.length - 1 - tail] &&
			shared(old[old.length - 1 - tail])
		)
			tail++;
		while (
			tail > 0 &&
			WORD.test(old[old.length - tail]) &&
			(WORD.test(old[old.length - 1 - tail] ?? '') || WORD.test(fresh[fresh.length - 1 - tail] ?? ''))
		)
			tail--;
		if (head === old.length && head === fresh.length) continue;
		entries.push({ id, from: a + head, to: b - tail, restore: old.slice(head, old.length - tail) });
	}
	return withOld(entries);
}
