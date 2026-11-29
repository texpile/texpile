// one with no item before it stays, as LyX keeps a depth to one past the paragraph above
import { createDedentListCommand, createIndentListCommand, listKeymap } from 'prosemirror-flat-list';
import type { Node as PMNode } from 'prosemirror-model';
import type { Command, EditorState, Transaction } from 'prosemirror-state';

/** the lists from the outermost down to one item, which the language can or cannot write */
export type ListNestingFits = (lists: readonly PMNode[]) => boolean;

function nestingBreaks(doc: PMNode, from: number, to: number, fits: ListNestingFits): number {
	const $from = doc.resolve(from);
	const $to = doc.resolve(to);
	let breaks = 0;
	doc.nodesBetween($from.depth ? $from.before(1) : from, $to.depth ? $to.after(1) : to, (node, pos) => {
		if (node.type.name !== 'list') return true;
		const $pos = doc.resolve(pos);
		const lists = [...Array.from({ length: $pos.depth }, (_, i) => $pos.node(i + 1)).filter((n) => n.type.name === 'list'), node];
		if (!fits(lists)) breaks++;
		return true;
	});
	return breaks;
}

export function indentListItem(fits?: ListNestingFits): Command {
	const indent = createIndentListCommand();
	function indentWithin(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
		let nested: Transaction | null = null;
		if (!indent(state, (tr) => (nested = tr))) return false;
		const tr = nested as Transaction | null;
		if (!tr) return true;
		const { from, to } = state.selection;
		if (!fits || nestingBreaks(tr.doc, tr.selection.from, tr.selection.to, fits) <= nestingBreaks(state.doc, from, to, fits))
			dispatch?.(tr);
		return true;
	}
	return (state, dispatch) => {
		const { $from } = state.selection;
		for (let depth = $from.depth; depth > 0; depth--) {
			if ($from.node(depth).type.name !== 'list') continue;
			const index = $from.index(depth - 1);
			const before = index > 0 ? $from.node(depth - 1).child(index - 1) : null;
			return before?.type.name === 'list' ? indentWithin(state, dispatch) : true;
		}
		return indentWithin(state, dispatch);
	};
}

function holdsOnlyLists(node: PMNode): boolean {
	return node.type.name === 'list' && node.childCount > 0 && node.content.content.every((child) => child.type.name === 'list');
}

// an item taken out of its list leaves its sub-items in an empty item (`- - three`): they move up a level instead
function unwrapListsHoldingOnlyLists(before: EditorState, tr: Transaction): Transaction {
	const start = before.doc.content.findDiffStart(tr.doc.content);
	const end = before.doc.content.findDiffEnd(tr.doc.content);
	if (start == null || !end) return tr;
	const found: number[] = [];
	tr.doc.nodesBetween(start, Math.max(start, end.b), (node, pos) => {
		if (holdsOnlyLists(node)) found.push(pos);
	});
	for (const pos of found.reverse()) {
		const node = tr.doc.nodeAt(pos);
		if (node && holdsOnlyLists(node)) tr.replaceWith(pos, pos + node.nodeSize, node.content);
	}
	return tr;
}

export function dedentListItem(): Command {
	const dedent = createDedentListCommand();
	return (state, dispatch) => dedent(state, dispatch && ((tr) => dispatch(unwrapListsHoldingOnlyLists(state, tr))));
}

export function listKeymapNestingUnderItem(fits?: ListNestingFits): Record<string, Command> {
	return { ...listKeymap, 'Mod-]': indentListItem(fits), 'Mod-[': dedentListItem() };
}
