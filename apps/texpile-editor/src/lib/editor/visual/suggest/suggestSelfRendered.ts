// a formula or a raw block a suggestion changes inside: drawn as its old self taken out and its new self put in, as the
// editor's own edit leaves it, because what draws it has no place for marks in its words
import { Fragment, type Mark, type Node as PMNode } from 'prosemirror-model';
import type { Transform } from 'prosemirror-transform';
import type { Segment } from '../sourceSpans';
import { isSelfRendered } from '../diff/selfRendered';
import { addedMark, removedMark, suggestionMarkOf, suggestionOf } from './suggestSchema';

type Kind = 'added' | 'removed';

// the node as one version has it: the other version's words left out, no suggestion marks inside
function versionOf(node: PMNode, keep: Kind): PMNode {
	const kids: PMNode[] = [];
	node.forEach((child) => {
		const m = suggestionMarkOf(child.marks);
		if (m && m.kind !== keep) return;
		const marks = child.marks.filter((x) => !suggestionMarkOf([x]));
		kids.push(child.isText ? child.mark(marks) : versionOf(child, keep).mark(marks));
	});
	return node.copy(Fragment.fromArray(kids));
}

// the suggestion in its words, and the one kind every word has when they all have one
function suggestionInside(node: PMNode): { id: string; only: Kind | null } | null {
	let id: string | null = null;
	const kinds = new Set<Kind | 'live'>();
	node.descendants((child) => {
		if (!child.isText) return true;
		const m = suggestionMarkOf(child.marks);
		id ??= m?.id ?? null;
		kinds.add(m?.kind ?? 'live');
		return false;
	});
	if (!id) return null;
	const [one] = kinds;
	return { id, only: kinds.size === 1 && one !== 'live' ? one : null };
}

function marked(node: PMNode, kind: Kind, id: string): PMNode {
	const schema = node.type.schema;
	if (node.isInline) return node.mark((kind === 'added' ? addedMark(schema, id) : removedMark(schema, id)).addToSet(node.marks));
	return node.type.create({ ...node.attrs, suggest: { [kind]: id } }, node.content, node.marks);
}

export function splitSelfRendered(tr: Transform): void {
	const found: { pos: number; node: PMNode; id: string; only: Kind | null }[] = [];
	tr.doc.descendants((node, pos) => {
		if (node.isLeaf || !isSelfRendered(node)) return true;
		const inside = suggestionOf(node) || suggestionMarkOf(node.marks) ? null : suggestionInside(node);
		// a chip whose words are all one kind keeps them marked, as the editor's own edit leaves it
		if (inside && !(inside.only && node.isInline)) found.push({ pos, node, ...inside });
		return false;
	});
	for (const { pos, node, id, only } of found.reverse()) {
		const nodes = only
			? [marked(versionOf(node, only), only, id)]
			: [marked(versionOf(node, 'removed'), 'removed', id), marked(versionOf(node, 'added'), 'added', id)];
		tr.replaceWith(pos, pos + node.nodeSize, nodes);
	}
}

/** a formula read whole whose words are its bytes between two equal delimiters: those words as a run of their own */
export function wordsAsBytes(doc: PMNode, leaf: Segment, merged: string): Segment | null {
	const node = doc.nodeAt(leaf.pmFrom);
	if (!node || node.isLeaf || !isSelfRendered(node) || node.childCount !== 1 || !node.firstChild!.isText) return null;
	const words = node.textContent;
	const bytes = merged.slice(leaf.srcFrom, leaf.srcTo);
	const edge = (bytes.length - words.length) / 2;
	if (!Number.isInteger(edge) || edge < 0 || bytes.slice(edge, bytes.length - edge) !== words) return null;
	const at = leaf.pmFrom + 1;
	return { pmFrom: at, pmTo: at + words.length, srcFrom: leaf.srcFrom + edge, srcTo: leaf.srcTo - edge, kind: 'text' };
}

/** a piece that takes part of a delimiter and not the whole formula */
export function cutsDelimiter(leaf: Segment, words: Segment, pieces: { from: number; to: number }[]): boolean {
	return pieces.some(
		(p) =>
			!(p.from <= leaf.srcFrom && leaf.srcTo <= p.to) &&
			((p.from < words.srcFrom && p.to > leaf.srcFrom) || (p.to > words.srcTo && p.from < leaf.srcTo))
	);
}

// a chip or formula whose words are all one suggestion carries it on itself, as the editor's own edit leaves it
export function marksOnChips(tr: Transform): void {
	const whole: { pos: number; size: number; mark: Mark }[] = [];
	tr.doc.descendants((node, pos) => {
		if (node.isText || !node.isInline) return true;
		const marks: (Mark | undefined)[] = [];
		node.descendants((child) => {
			if (child.isText) marks.push(child.marks.find((m) => m.type.name === 'suggest_added' || m.type.name === 'suggest_removed'));
		});
		const first = marks[0];
		if (first && marks.every((m) => m && m.eq(first))) whole.push({ pos, size: node.nodeSize, mark: first });
		return false;
	});
	for (const w of whole) {
		tr.removeMark(w.pos + 1, w.pos + w.size - 1, w.mark.type);
		tr.addNodeMark(w.pos, w.mark);
	}
}
