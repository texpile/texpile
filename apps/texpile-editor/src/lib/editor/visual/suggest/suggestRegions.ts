import type { Node as PMNode } from 'prosemirror-model';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import type { Segment, SourceMap } from '../sourceSpans';
import { holdsSuggestions } from './suggestStrip';
import { suggestionMarkOf, suggestionOf } from './suggestSchema';

export type Child = { node: PMNode; pos: number; src: Segment | null };

export type Region = { first: number; last: number; marks: SuggestionMark[] };

export function childrenOf(doc: PMNode, map: SourceMap): Child[] {
	const out: Child[] = [];
	let b = 0;
	doc.forEach((node, pos) => {
		while (b < map.blocks.length && map.blocks[b].pmTo <= pos) b++;
		const seg = map.blocks[b];
		out.push({ node, pos, src: seg && seg.pmFrom <= pos && pos + node.nodeSize <= seg.pmTo ? seg : null });
	});
	return out;
}

/** the children a stretch of the text touches, one more each side, and the ones beside them that write nothing */
function regionAround(kids: Child[], m: SuggestionMark): [number, number] | null {
	const r = touchedAround(kids, m.from, m.to, m.id);
	if (!r) return null;
	return wholeConstructs(kids, r[0], r[1]);
}

// a construct the parse made several blocks of (an itemize, one per item) goes whole
function wholeConstructs(kids: Child[], from: number, to: number): [number, number] {
	let first = from;
	let last = to;
	for (let j = first - 1; j >= 0; j--) {
		if (takenOut(kids[j])) continue;
		if (!oneConstruct(kids[j], kids[first])) break;
		first = j;
	}
	for (let j = last + 1; j < kids.length; j++) {
		if (takenOut(kids[j])) continue;
		if (!oneConstruct(kids[last], kids[j])) break;
		last = j;
	}
	return [first, last];
}

// a block a suggestion took out sits among the items of its construct without being one of the file's
function takenOut(k: Child): boolean {
	return !k.src && !!suggestionOf(k.node)?.removed;
}

// the items of one environment, even where an edit wrote them as bytes of their own
function oneConstruct(a: Child, b: Child): boolean {
	const key = a.node.attrs.envKey;
	if ((!!a.src && a.src === b.src) || (typeof key === 'string' && key !== '' && key === b.node.attrs.envKey)) return true;
	// a display inside a paragraph: the prose either side is the same paragraph of the file
	return (b.node.attrs.inParagraph === true && a.node.isTextblock) || (a.node.attrs.continuesAfter === true && b.node.isTextblock);
}

function touchedAround(kids: Child[], from: number, to: number, id: string): [number, number] | null {
	let first = -1;
	let last = -1;
	kids.forEach((k, i) => {
		if (!k.src || k.src.srcTo < from || k.src.srcFrom > to) return;
		if (first < 0) first = i;
		last = i;
	});
	if (first < 0) {
		// a stretch between two blocks: the blocks on each side
		kids.forEach((k, i) => {
			if (k.src && k.src.srcTo <= from) first = i;
			if (k.src && k.src.srcFrom >= to && last < 0) last = i;
		});
		if (first < 0) first = last;
		if (last < 0) last = first;
		// nothing written at all (the whole body taken out): the whole document
		if (first < 0) return kids.length && kids.every((k) => !k.src) ? [0, kids.length - 1] : null;
		while (first > 0 && silent(kids[first - 1], id)) first--;
		while (last < kids.length - 1 && silent(kids[last + 1], id)) last++;
		return [first, last];
	}
	// a stretch reaching into the gap beside its blocks takes the block across that gap too
	if (first > 0 && from < kids[first].src!.srcFrom) first = prevWritten(kids, first);
	if (last < kids.length - 1 && to > kids[last].src!.srcTo) last = nextWritten(kids, last);
	while (first > 0 && silent(kids[first - 1], id)) first--;
	while (last < kids.length - 1 && silent(kids[last + 1], id)) last++;
	return [first, last];
}

// a block that writes nothing, other than one another suggestion took out, which is that one's to build
function silent(k: Child, id: string): boolean {
	return !k.src && (!holdsSuggestions(k.node) || idsIn(k.node).has(id));
}

function idsIn(block: PMNode): Set<string> {
	const ids = new Set<string>();
	block.descendants((node) => {
		for (const v of Object.values(suggestionOf(node) ?? {})) if (typeof v === 'string') ids.add(v);
		const mark = suggestionMarkOf(node.marks);
		if (mark) ids.add(mark.id);
	});
	for (const v of Object.values(suggestionOf(block) ?? {})) if (typeof v === 'string') ids.add(v);
	return ids;
}

function prevWritten(kids: Child[], i: number): number {
	let j = i - 1;
	while (j > 0 && !kids[j].src) j--;
	return j;
}

function nextWritten(kids: Child[], i: number): number {
	let j = i + 1;
	while (j < kids.length - 1 && !kids[j].src) j++;
	return j;
}

export function srcRange(kids: Child[], first: number, last: number): { from: number; to: number } | null {
	const placed = kids.slice(first, last + 1).filter((k) => k.src);
	if (placed.length === 0) return null;
	return { from: Math.min(...placed.map((k) => k.src!.srcFrom)), to: Math.max(...placed.map((k) => k.src!.srcTo)) };
}

export function regionsOf(kids: Child[], marks: SuggestionMark[], hidden: Set<string>): Region[] {
	const spans: Region[] = [];
	for (const m of marks) {
		const r = regionAround(kids, m);
		if (!r) hidden.add(m.id);
		else spans.push({ first: r[0], last: r[1], marks: [m] });
	}
	kids.forEach((k, i) => {
		if (!holdsSuggestions(k.node) || emptyLine(k.node)) return;
		const [first, last] = wholeConstructs(kids, i, i);
		spans.push({ first, last, marks: [] });
	});
	spans.sort((a, b) => a.first - b.first);
	const out: Region[] = [];
	for (const s of spans) {
		const last = out[out.length - 1];
		if (last && s.first <= last.last) {
			last.last = Math.max(last.last, s.last);
			last.marks.push(...s.marks);
		} else out.push({ ...s, marks: [...s.marks] });
	}
	return out;
}

// an empty line writes nothing, so the file cannot say it is there: it stays as the editor has it
export function emptyLine(node: PMNode): boolean {
	return node.isTextblock && node.content.size === 0;
}
