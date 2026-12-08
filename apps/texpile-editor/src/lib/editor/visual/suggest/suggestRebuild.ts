// the editor's document is only ever what the file and its log make: after any change, the blocks that hold
// suggestions are built again from them at once, so the document never holds a state of its own
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { SuggestionMark, VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { buildSuggestions, sameShownBlocks, type SuggestionSource } from './suggestBuild';
import { KEEP_AS_IS } from './record/suggestRecord';
import { suggestionMarkOf, suggestionOf } from './suggestSchema';
import { parseOf } from '../parseOrigins';
import { parseCarryKey } from '../parseCarry';
import { rememberOldVersion } from './suggestStrip';

export function marksOf(recorded: VisualSuggestions): SuggestionMark[] {
	const text = recorded.after;
	return recorded.entries.map((e) => ({
		...e,
		mine: true,
		anchor: { quote: text.slice(e.from, e.to), prefix: '', suffix: '', start: e.from, end: e.to }
	}));
}

// the caret's place in the new version: which of the range's textblocks, and how many of its new words before it
type CaretPlace = { block: number; words: number };

function newTextblocks(doc: PMNode, from: number, to: number): number[] {
	const out: number[] = [];
	doc.nodesBetween(from, to, (node, at) => {
		if (suggestionOf(node)?.removed) return false;
		if (!node.isTextblock) return true;
		out.push(at);
		return false;
	});
	return out;
}

function newWords(doc: PMNode, block: number, until: number): number {
	let n = 0;
	const node = doc.nodeAt(block)!;
	node.forEach((child, offset) => {
		const at = block + 1 + offset;
		if (at >= until || suggestionMarkOf(child.marks)?.kind === 'removed') return;
		n += child.isText ? Math.min(child.nodeSize, until - at) : 1;
	});
	return n;
}

function caretPlace(doc: PMNode, from: number, to: number, head: number): CaretPlace | null {
	const blocks = newTextblocks(doc, from, to);
	const block = blocks.findLastIndex((at) => at < head);
	return block < 0 ? null : { block, words: newWords(doc, blocks[block], head) };
}

function caretAt(doc: PMNode, from: number, to: number, place: CaretPlace): number {
	const blocks = newTextblocks(doc, from, to);
	if (!blocks.length) return -1;
	const at = blocks[Math.min(place.block, blocks.length - 1)];
	const node = doc.nodeAt(at)!;
	let left = place.words;
	let found = at + node.nodeSize - 1;
	node.forEach((child, offset) => {
		if (found < at + node.nodeSize - 1 || suggestionMarkOf(child.marks)?.kind === 'removed') return;
		const size = child.isText ? child.nodeSize : 1;
		if (left <= size) found = at + 1 + offset + left;
		else left -= size;
	});
	return found;
}

// documents known to write a file and its log: one the editor recorded them from, or one a build made of them
const knownDocs = new WeakMap<PMNode, { text: string; marks: SuggestionMark[]; built: boolean }>();

/** the document a build from the file and its log made, before anything else changed it */
export function builtFromLog(doc: PMNode): boolean {
	return !!knownDocs.get(doc)?.built;
}

function knownAs(doc: PMNode, text: string, marks: SuggestionMark[]): { built: boolean } | null {
	const was = knownDocs.get(doc);
	const same =
		!!was &&
		was.text === text &&
		was.marks.length === marks.length &&
		was.marks.every((m, i) => m.id === marks[i].id && m.from === marks[i].from && m.to === marks[i].to && m.restore === marks[i].restore);
	return same ? was : null;
}

function blocksOf(doc: PMNode, from: number, to: number): PMNode[] {
	const out: PMNode[] = [];
	doc.slice(from, to).content.forEach((n) => out.push(n));
	return out;
}

/** builds the blocks that hold suggestions from the file and its log; the ids it could not draw */
export function rebuildNow(view: EditorView, marks: SuggestionMark[], source: SuggestionSource): Set<string> {
	const doc = view.state.doc;
	const built = buildSuggestions(doc, marks, source);
	const known = knownAs(doc, source.text, marks);
	// a document that writes this file and log keeps its own spaces; a block the build reads otherwise is built again
	const replacements = known
		? built.replacements.filter((r) => !sameShownBlocks(blocksOf(doc, r.from, r.to), r.nodes))
		: built.replacements;
	if (!replacements.length) {
		const own = parseOf(doc);
		if (own) rememberOldVersion(own, built.old);
		return built.hidden;
	}
	if (known && import.meta.env.DEV) console.error('suggestions: the document drifted from the file and its log');
	// a build of what a build made changes nothing, or building again would never end
	if (known?.built) return built.hidden;
	const parse = built.now ?? parseOf(doc);
	if (parse) rememberOldVersion(parse, built.old);
	const tr = view.state.tr;
	const head = view.state.selection.head;
	const around = replacements.find((r) => r.from <= head && head <= r.to);
	const place = around && caretPlace(doc, around.from, around.to, head);
	for (const r of [...replacements].sort((a, b) => b.from - a.from)) tr.replaceWith(r.from, r.to, r.nodes);
	if (around && place) {
		const from = tr.mapping.map(around.from, -1);
		const size = around.nodes.reduce((s, n) => s + n.nodeSize, 0);
		const at = caretAt(tr.doc, from, from + size, place);
		if (at >= 0) tr.setSelection(TextSelection.near(tr.doc.resolve(at)));
	}
	knownDocs.set(tr.doc, { text: source.text, marks, built: true });
	if (built.now) tr.setMeta(parseCarryKey, built.now);
	view.dispatch(tr.setMeta(KEEP_AS_IS, true).setMeta('addToHistory', false));
	return built.hidden;
}

/** after any change to the document, what the file and its log make of the blocks the suggestions are in */
export function rebuildFromLog(view: EditorView, doc: PMNode, marks: SuggestionMark[], source: SuggestionSource, recorded: boolean): void {
	if (recorded) knownDocs.set(doc, { text: source.text, marks, built: false });
	queueMicrotask(() => {
		if (!view.isDestroyed && view.state.doc === doc) rebuildNow(view, marks, source);
	});
}
