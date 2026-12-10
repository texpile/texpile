// the caret as a place in the new version, which reads the same in every document that writes it
import type { Node as PMNode } from 'prosemirror-model';
import { suggestionMarkOf, suggestionOf } from './suggestSchema';

// the caret's place in the new version: which of the range's textblocks, and how many of its new words before it
export type CaretPlace = { block: number; words: number };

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

export function caretPlace(doc: PMNode, from: number, to: number, head: number): CaretPlace | null {
	const blocks = newTextblocks(doc, from, to);
	const block = blocks.findLastIndex((at) => at < head);
	return block < 0 ? null : { block, words: newWords(doc, blocks[block], head) };
}

export function caretAt(doc: PMNode, from: number, to: number, place: CaretPlace): number {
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
