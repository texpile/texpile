// a region the file and its log cannot be read through (a piece that takes a delimiter of a format): each block drawn
// as the words its old and new versions differ in, old taken out before new put in
import { Fragment, type Mark, type Node as PMNode } from 'prosemirror-model';
import { blockEq } from '../blockPatch';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import { addedMark, removedMark } from './suggestSchema';

function markedAll(content: Fragment, mark: Mark): Fragment {
	const out: PMNode[] = [];
	content.forEach((child) => out.push(child.mark(mark.addToSet(child.marks))));
	return Fragment.fromArray(out);
}

/** the suggestion a change belongs to, by the words it takes out and puts in, or a break */
export type SuggestionOfChange = (removed: string, added: string) => string;

function wordsDiffer(was: PMNode, now: PMNode, idOf: SuggestionOfChange): PMNode {
	const schema = now.type.schema;
	const start = was.content.findDiffStart(now.content);
	if (start === null) return now;
	const end = was.content.findDiffEnd(now.content) ?? { a: was.content.size, b: now.content.size };
	const endA = Math.max(end.a, start);
	const endB = Math.max(end.b, start);
	const id = idOf(
		was.content.cut(start, endA).textBetween(0, endA - start, ' ', ' '),
		now.content.cut(start, endB).textBetween(0, endB - start, ' ', ' ')
	);
	const content = now.content
		.cut(0, start)
		.append(markedAll(was.content.cut(start, endA), removedMark(schema, id)))
		.append(markedAll(now.content.cut(start, endB), addedMark(schema, id)))
		.append(now.content.cut(endB));
	return now.copy(content);
}

function startsWith(whole: PMNode, part: PMNode): boolean {
	const at = whole.content.findDiffStart(part.content);
	return at === null || at >= part.content.size;
}

function withSuggest(node: PMNode, change: Record<string, string>): PMNode {
	return node.type.create({ ...node.attrs, suggest: change }, node.content, node.marks);
}

/** the blocks with their differing words marked, a break taken out or put in between two of them; null when the blocks
 *  themselves differ */
export function asWords(oldNodes: PMNode[], newNodes: PMNode[], idOf: SuggestionOfChange): PMNode[] | null {
	const olds = [...oldNodes];
	const news = [...newNodes];
	const out: PMNode[] = [];
	let i = 0;
	let j = 0;
	while (i < olds.length && j < news.length) {
		const was = olds[i];
		const now = news[j];
		const textual = was.isTextblock && now.isTextblock;
		if (blockEq(was, now)) out.push(now);
		else if (textual && olds.length - i > news.length - j && was.type === now.type && startsWith(now, was)) {
			// a break taken out: the rest of the joined block is the next old block's words
			out.push(withSuggest(was, { joined: idOf('\n', '') }));
			const next = olds[i + 1];
			news[j] = next.type.create(next.attrs, now.content.cut(was.content.size), next.marks);
			i++;
			continue;
		} else if (textual && news.length - j > olds.length - i && was.type === now.type && startsWith(was, now)) {
			// a break put in: the old block's rest is what the next new block's words differ from
			out.push(withSuggest(now, { split: idOf('', '\n') }));
			const next = news[j + 1];
			olds[i] = next.type.create(next.attrs, was.content.cut(now.content.size), next.marks);
			j++;
			continue;
		} else if (textual && was.type === now.type && attrsAlike(was, now)) out.push(wordsDiffer(was, now, idOf));
		else if (!textual && was.type === now.type && was.childCount === now.childCount && attrsAlike(was, now)) {
			const inner = asWords(childrenOf(was), childrenOf(now), idOf);
			if (!inner) return null;
			out.push(now.copy(Fragment.fromArray(inner)));
		} else if (olds.length - i === news.length - j) {
			// a block that became another kind (a list item a paragraph): the old one out, the new one in
			const id = was.textContent === now.textContent ? idOf('', '') : idOf(was.textContent, now.textContent);
			out.push(withSuggest(was, { removed: id }), withSuggest(now, { added: id }));
		} else return null;
		i++;
		j++;
	}
	return i === olds.length && j === news.length ? out : null;
}

function childrenOf(node: PMNode): PMNode[] {
	const out: PMNode[] = [];
	node.forEach((child) => out.push(child));
	return out;
}

// the gap after a block is the break between it and the next, drawn with the next one
function attrsAlike(a: PMNode, b: PMNode): boolean {
	return JSON.stringify({ ...a.attrs, suggest: null, typGap: null }) === JSON.stringify({ ...b.attrs, suggest: null, typGap: null });
}

// the mark whose bytes hold the most of a change's words; a break or a block's kind goes to one that changes no words
export function changeOwner(marks: SuggestionMark[], text: string, removed: string, added: string): string {
	function score(m: SuggestionMark): number {
		const now = text.slice(m.from, m.to);
		if (!removed.trim() && !added.trim()) return /[\p{L}\p{N}]/u.test(m.restore + now) ? 0 : 1;
		return overlapOf(m.restore, removed) + overlapOf(now, added);
	}
	return marks.reduce((a, b) => (score(b) > score(a) ? b : a)).id;
}

function overlapOf(bytes: string, words: string): number {
	return words
		.split(/\s+/)
		.filter((w) => w && bytes.includes(w))
		.reduce((n, w) => n + w.length, 0);
}
