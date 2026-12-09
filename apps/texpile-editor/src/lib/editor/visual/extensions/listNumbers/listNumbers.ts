// an ordered item's number, counted from the document: the stylesheet's counter ran on from other lists (1., 4.)
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey, type Transaction } from 'prosemirror-state';
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from 'prosemirror-transform';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { nodesAt } from '../nodesAt';

export type OrderedItem = { node: PMNode; pos: number; parent: PMNode; index: number };
export type OrderedRun = { items: OrderedItem[]; depth: number };
export type ItemLabels = Map<number, string>;
export type BulletItem = { node: PMNode; pos: number; depth: number };

export const MARKDOWN_BULLETS = ['\u2022', '\u25E6', '\u25AA'] as const;
export const TYPST_BULLETS = ['\u2022', '\u2023', '\u2013'] as const;

function isOrdered(node: PMNode): boolean {
	return node.type.name === 'list' && node.attrs.kind === 'ordered';
}

/** `together(parent, index)`: whether the item at `index` goes on counting the ordered item before it */
export function orderedRuns(
	doc: PMNode,
	together: (parent: PMNode, index: number) => boolean = () => true,
	writesNothing: (node: PMNode) => boolean = () => false
): OrderedRun[] {
	const runs: OrderedRun[] = [];
	function walk(parent: PMNode, start: number, depth: number): void {
		let run: OrderedRun | null = null;
		parent.forEach((node, offset, index) => {
			const pos = start + offset;
			const item = { node, pos, parent, index };
			if (writesNothing(node)) return;
			if (!isOrdered(node)) run = null;
			else if (run && together(parent, index)) run.items.push(item);
			else runs.push((run = { items: [item], depth }));
			if (!node.isLeaf && !node.isTextblock) walk(node, pos + 1, depth + (isOrdered(node) ? 1 : 0));
		});
	}
	walk(doc, 0, 0);
	return runs.sort((a, b) => a.items[0].pos - b.items[0].pos);
}

function isBullet(node: PMNode): boolean {
	return node.type.name === 'list' && node.attrs.kind === 'bullet' && node.attrs.envName !== 'description';
}

/** every bullet item with the number of bullet lists around it */
export function bulletItems(doc: PMNode): BulletItem[] {
	const items: BulletItem[] = [];
	function walk(parent: PMNode, start: number, depth: number): void {
		parent.forEach((node, offset) => {
			const pos = start + offset;
			const bullet = isBullet(node);
			if (bullet) items.push({ node, pos, depth });
			if (!node.isLeaf && !node.isTextblock) walk(node, pos + 1, depth + (bullet ? 1 : 0));
		});
	}
	walk(doc, 0, 0);
	return items;
}

export function bulletLabels(doc: PMNode, markOf: (item: BulletItem) => string): ItemLabels {
	return new Map(bulletItems(doc).map((item) => [item.pos, markOf(item)]));
}

export function isEmptyParagraph(node: PMNode): boolean {
	return node.type.name === 'paragraph' && node.content.size === 0;
}

export type PlainNumbering = {
	/** an item's own number, where the language lets any item set one (typst's `5.`) */
	explicit?: (node: PMNode) => number | null;
	/** a node the save leaves out, so the items on either side stay one list */
	writesNothing?: (node: PMNode) => boolean;
};

export function plainItemLabels(doc: PMNode, { explicit = () => null, writesNothing }: PlainNumbering = {}): ItemLabels {
	const out: ItemLabels = new Map();
	for (const run of orderedRuns(doc, undefined, writesNothing)) {
		let value = Number(run.items[0].node.attrs.order ?? 1) - 1;
		for (const item of run.items) {
			value = explicit(item.node) ?? value + 1;
			out.set(item.pos, `${value}.`);
		}
	}
	return out;
}

/** numbers by the plain rule and bullets by the cycle of marks the language prints */
export function itemLabelsWithBullets(marks: readonly string[], numbering?: PlainNumbering): (doc: PMNode) => ItemLabels {
	return (doc) => new Map([...plainItemLabels(doc, numbering), ...bulletLabels(doc, (item) => marks[item.depth % marks.length])]);
}

const key = new PluginKey<DecorationSet>('list-numbers');

function decorate(doc: PMNode, labelsOf: (doc: PMNode) => ItemLabels): DecorationSet {
	const decorations: Decoration[] = [];
	const labels = labelsOf(doc);
	const nodes = nodesAt(doc, labels.keys());
	for (const [pos, label] of labels) {
		const node = nodes.get(pos);
		if (node) decorations.push(Decoration.node(pos, pos + node.nodeSize, { 'data-item-label': label }));
	}
	return DecorationSet.create(doc, decorations);
}

/** typing and deleting inside one textblock that stays filled: an empty paragraph can join two runs of items */
export function editsInsideTextblocks(tr: Transaction): boolean {
	return tr.steps.every((step, i) => {
		// Suggesting marks what it types
		if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) return true;
		if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return false;
		let inline = true;
		step.slice.content.forEach((node) => (inline &&= node.isInline));
		const $from = tr.docs[i].resolve(step.from);
		const size = $from.parent.content.size;
		const filled = size > 0 && size - (step.to - step.from) + step.slice.size > 0;
		return inline && filled && $from.parent.isTextblock && step.to <= $from.end();
	});
}

export function listNumbersPlugin(labelsOf: (doc: PMNode) => ItemLabels = plainItemLabels): Plugin<DecorationSet> {
	return new Plugin<DecorationSet>({
		key,
		state: {
			init: (_, state) => decorate(state.doc, labelsOf),
			apply: (tr, set) => {
				if (!tr.docChanged) return set;
				return editsInsideTextblocks(tr) ? set.map(tr.mapping, tr.doc) : decorate(tr.doc, labelsOf);
			}
		},
		props: { decorations: (state) => key.getState(state) }
	});
}
