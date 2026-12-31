// a suggestion held in the document: added and removed words as marks, whole blocks and breaks by attribute
import type { MarkSpec, Schema, Mark, Node as PMNode } from 'prosemirror-model';

export const ADDED = 'suggest_added';
export const REMOVED = 'suggest_removed';
const BOTH = `${ADDED} ${REMOVED}`;

/** what a suggestion does to a block: put it in, take it out, take out or put in the break after it; `was` is the
 *  old version's own record of a block both versions have (the source an environment was read from) */
export type BlockSuggestion = { added?: string; removed?: string; joined?: string; split?: string; was?: Record<string, unknown> };

const removedLook = 'text-decoration: line-through; background-color: color-mix(in srgb, var(--diff-delete-tint) 16%, transparent)';
const addedLook = 'text-decoration: none; background-color: color-mix(in srgb, var(--diff-insert-tint) 18%, transparent)';

const added: MarkSpec = {
	attrs: { id: { default: '' } },
	inclusive: false,
	excludes: BOTH,
	parseDOM: [],
	toDOM: (mark) => ['ins', { class: 'pm-suggest-added', 'data-comment': mark.attrs.id, style: addedLook }, 0]
};

const removed: MarkSpec = {
	attrs: { id: { default: '' } },
	inclusive: false,
	excludes: BOTH,
	parseDOM: [],
	toDOM: (mark) => ['del', { class: 'pm-suggest-removed', 'data-comment': mark.attrs.id, style: removedLook }, 0]
};

type Specs = { nodes: Schema['spec']['nodes']; marks: Schema['spec']['marks'] };

/** every node can be suggested, and every textblock can hold suggested words, code included */
export function withSuggestionSpecs({ nodes, marks }: Specs): Specs {
	let out = nodes;
	nodes.forEach((name, node) => {
		if (name === 'doc' || name === 'text') return;
		const allowed = node.marks === '' ? BOTH : node.marks && node.marks !== '_' ? `${node.marks} ${BOTH}` : node.marks;
		// an inline node is marked like a word; only a block carries the attribute
		const attrs = node.inline ? node.attrs : { ...node.attrs, suggest: { default: null } };
		out = out.update(name, { ...node, marks: allowed, attrs });
	});
	return { nodes: out, marks: marks.prepend({ [ADDED]: added, [REMOVED]: removed }) };
}

export function suggestionOf(node: PMNode): BlockSuggestion | null {
	return (node.attrs.suggest as BlockSuggestion | null | undefined) ?? null;
}

export function addedMark(schema: Schema, id: string): Mark {
	return schema.marks[ADDED].create({ id });
}

export function removedMark(schema: Schema, id: string): Mark {
	return schema.marks[REMOVED].create({ id });
}

export function isRemoved(marks: readonly Mark[]): boolean {
	return marks.some((m) => m.type.name === REMOVED);
}

/** a range without the deleted text at its ends, or null when all its text is deleted */
export function trimRemoved(doc: PMNode, from: number, to: number): { from: number; to: number } | null {
	let first = -1;
	let last = -1;
	let struck = false;
	doc.nodesBetween(from, to, (node, pos) => {
		if (!node.isInline) return true;
		if (isRemoved(node.marks)) struck = true;
		else {
			if (first < 0) first = Math.max(from, pos);
			last = Math.min(to, pos + node.nodeSize);
		}
		return false;
	});
	if (!struck) return { from, to };
	return first < 0 ? null : { from: first, to: last };
}

export function isAdded(marks: readonly Mark[]): boolean {
	return marks.some((m) => m.type.name === ADDED);
}

/** the suggestion a run of text belongs to, if any */
export function suggestionMarkOf(marks: readonly Mark[]): { kind: 'added' | 'removed'; id: string } | null {
	for (const m of marks) {
		if (m.type.name === ADDED) return { kind: 'added', id: m.attrs.id };
		if (m.type.name === REMOVED) return { kind: 'removed', id: m.attrs.id };
	}
	return null;
}

export function hasSuggestionSpecs(schema: Schema): boolean {
	return !!schema.marks[ADDED];
}

/** a block put in or taken out, or the break after it */
export function marksBlock(node: PMNode): boolean {
	const s = suggestionOf(node);
	return !!s && !!(s.added || s.removed || s.joined || s.split);
}

/** a block or inline node the suggestion takes out */
export function takenOut(node: PMNode): boolean {
	return !!suggestionOf(node)?.removed || isRemoved(node.marks);
}

/** a block's text as it reads once the suggestion is accepted */
export function textAsSuggested(node: PMNode): string {
	let text = '';
	node.descendants((child) => {
		if (isRemoved(child.marks)) return false;
		if (child.isText) text += child.text;
		else if (child.isLeaf) text += child.type.spec.leafText?.(child) ?? '';
		return true;
	});
	return text;
}
