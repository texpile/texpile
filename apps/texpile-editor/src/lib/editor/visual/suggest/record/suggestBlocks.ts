// a change the words alone cannot carry: the old form stays beside the new one, taken out, and the new one is marked
import type { Mark, Node as PMNode } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { AddMarkStep, AttrStep, RemoveMarkStep, type Step } from 'prosemirror-transform';
import { addedMark, isAdded, isRemoved, removedMark, suggestionOf } from '../suggestSchema';
import { inlineKind, kindAround } from './suggestKinds';
import { stripSuggestions } from '../suggestStrip';

/** a block as one version has it: the other version's words left out, its own unmarked */
function versionOf(node: PMNode, version: 'old' | 'new'): PMNode {
	const wrapped = node.type.schema.topNodeType.create(null, [node]);
	return stripSuggestions(wrapped, version).doc.firstChild ?? node;
}

function withSuggest(node: PMNode, change: Record<string, string>): PMNode {
	return node.type.create({ ...node.attrs, suggest: { ...(suggestionOf(node) ?? {}), ...change } }, node.content, node.marks);
}

/** the sibling blocks a change from `from` to `to` sits in, as a range of their parent */
function blocksAround(doc: PMNode, from: number, to: number): { start: number; end: number; depth: number } | null {
	const $from = doc.resolve(from);
	const $to = doc.resolve(to);
	// from inside a formula's words, the paragraph around it
	const range = $from.blockRange($to, (node) => !node.inlineContent);
	if (!range) return null;
	return { start: range.start, end: range.end, depth: range.depth };
}

/**
 * The blocks `step` changes, kept as they were and taken out, then changed and marked as put in. A block a
 * suggestion put in is changed in place. False when the step does not apply.
 */
export function suggestAsBlocks(tr: Transaction, step: Step, id: string): boolean {
	const map = step.getMap();
	let lo = Infinity;
	let hi = -Infinity;
	map.forEach((oldStart, oldEnd) => {
		lo = Math.min(lo, oldStart);
		hi = Math.max(hi, oldEnd);
	});
	const ranged = step as unknown as { from?: number; to?: number; pos?: number };
	if (lo === Infinity) {
		lo = ranged.from ?? ranged.pos ?? 0;
		hi = ranged.to ?? (ranged.pos !== undefined ? ranged.pos + 1 : lo);
	}
	const around = blocksAround(tr.doc, lo, hi);
	// blocks put in between two others, as a drop by the block handle does
	if (!around && lo === hi) return replaceAdded(tr, step, lo, lo, id);
	if (!around) return !tr.maybeStep(step).failed;
	const { start, end } = around;
	const olds: PMNode[] = [];
	tr.doc.nodesBetween(start, end, (node, pos) => {
		if (pos < start || pos >= end) return true;
		olds.push(node);
		return false;
	});
	if (kindAround(tr.doc.resolve(start)) === 'added') return !tr.maybeStep(step).failed;
	// blocks a suggestion put in, written again: what replaces them is that suggestion's still
	const ownId = olds.length && olds.every((n) => suggestionOf(n)?.added) ? suggestionOf(olds[0])!.added! : null;
	if (ownId) return replaceAdded(tr, step, start, end, ownId);
	// what earlier suggestions took out joins this one, unless this one takes out nothing new
	const fresh = olds.some((n) => !suggestionOf(n)?.added && !suggestionOf(n)?.removed);
	const copies = olds
		.filter((n) => !suggestionOf(n)?.added)
		.map((n) => (suggestionOf(n)?.removed && !fresh ? n : withSuggest(versionOf(n, 'old'), { removed: id })));
	const before = tr.steps.length;
	if (tr.maybeStep(step).failed) return false;
	const newStart = tr.steps[before].getMap().map(start, -1);
	const newEnd = tr.steps[before].getMap().map(end, 1);
	const now: number[] = [];
	tr.doc.nodesBetween(newStart, newEnd, (node, pos) => {
		if (pos < newStart || pos >= newEnd) return true;
		now.push(pos);
		return false;
	});
	for (const pos of now.reverse()) {
		const node = tr.doc.nodeAt(pos)!;
		if (suggestionOf(node)?.removed) continue;
		const plain = versionOf(node, 'new');
		// an attribute step where the words stay, so the caret inside keeps its place
		if (plain.content.eq(node.content)) tr.setNodeMarkup(pos, undefined, withSuggest(plain, { added: id }).attrs, node.marks);
		else tr.replaceWith(pos, pos + node.nodeSize, withSuggest(plain, { added: id }));
	}
	tr.insert(newStart, copies);
	return true;
}

function replaceAdded(tr: Transaction, step: Step, start: number, end: number, id: string): boolean {
	const before = tr.steps.length;
	if (tr.maybeStep(step).failed) return false;
	const map = tr.steps[before].getMap();
	const from = map.map(start, -1);
	const to = map.map(end, 1);
	const plain: number[] = [];
	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (pos < from || pos >= to) return true;
		if (!suggestionOf(node)) plain.push(pos);
		return false;
	});
	for (const pos of plain) tr.setNodeAttribute(pos, 'suggest', { added: id });
	return true;
}

/** an attribute changed on one node: an inline atom keeps its old self struck before it, a block above it */
export function suggestAttr(tr: Transaction, step: AttrStep, id: string): boolean {
	const node = tr.doc.nodeAt(step.pos);
	if (!node) return !tr.maybeStep(step).failed;
	const $pos = tr.doc.resolve(step.pos);
	const kind = node.isInline ? inlineKind(node, $pos) : suggestionOf(node)?.added ? 'added' : kindAround($pos);
	if (kind !== 'live') return !tr.maybeStep(step).failed;
	if (!node.isInline) return suggestAsBlocks(tr, step, id);
	const schema = tr.doc.type.schema;
	if (tr.maybeStep(step).failed) return false;
	tr.addMark(step.pos, step.pos + node.nodeSize, addedMark(schema, id));
	tr.insert(step.pos, node.mark(removedMark(schema, id).addToSet(node.marks)));
	return true;
}

/** a format put on or taken off words: the words as they were stay struck before them */
export function suggestFormat(tr: Transaction, step: AddMarkStep | RemoveMarkStep, id: string): boolean {
	const schema = tr.doc.type.schema;
	const live: { from: number; to: number }[] = [];
	tr.doc.nodesBetween(step.from, step.to, (node, pos) => {
		if (!node.isInline) return true;
		const kind = inlineKind(node, tr.doc.resolve(pos));
		const a = Math.max(pos, step.from);
		const b = Math.min(pos + node.nodeSize, step.to);
		if (b <= a || kind === 'removed') return false;
		if (kind === 'added') tr.step(step instanceof AddMarkStep ? new AddMarkStep(a, b, step.mark) : new RemoveMarkStep(a, b, step.mark));
		else live.push({ from: a, to: b });
		return false;
	});
	for (const r of live.reverse()) {
		const old = tr.doc.slice(r.from, r.to).content;
		const struck: PMNode[] = [];
		old.forEach((n) => struck.push(n.mark(removedMark(schema, id).addToSet(n.marks))));
		const to = r.to;
		if (step instanceof AddMarkStep) tr.addMark(r.from, to, step.mark);
		else tr.removeMark(r.from, to, step.mark);
		tr.addMark(r.from, to, addedMark(schema, id));
		tr.insert(r.from, struck);
	}
	return true;
}

/** an edit inside a formula or a code block: the node as it was stays, taken out, and the edited one is marked */
export function suggestInside(tr: Transaction, step: Step, at: number, id: string): boolean {
	const node = tr.doc.nodeAt(at);
	if (!node) return !tr.maybeStep(step).failed;
	const $at = tr.doc.resolve(at);
	const own = node.isInline ? inlineKind(node, $at) : suggestionOf(node)?.added ? 'added' : kindAround($at);
	if (own === 'added') return !tr.maybeStep(step).failed;
	const schema = tr.doc.type.schema;
	if (tr.maybeStep(step).failed) return false;
	const now = tr.doc.nodeAt(at);
	if (!now) return true;
	const marks = now.marks.filter((m) => m.type.name !== 'suggest_added');
	const was = node.isInline
		? node.type.create(node.attrs, node.content, removedMark(schema, id).addToSet(node.marks))
		: node.type.create({ ...node.attrs, suggest: { removed: id } }, node.content, node.marks);
	// the edited node stays where it is, so the caret and the formula's editor stay in it
	if (node.isInline) tr.setNodeMarkup(at, undefined, now.attrs, addedMark(schema, id).addToSet(marks));
	else tr.setNodeMarkup(at, undefined, { ...now.attrs, suggest: { added: id } }, marks);
	tr.insert(at, was);
	return true;
}

/** a textblock whose words are all one suggestion's taken-out words is that suggestion's removed block, as a rebuild
 *  from the file and its log draws it */
export function wholeRemovedBlocks(tr: Transaction): void {
	const range = changedRange(tr);
	if (!range) return;
	const { from, to } = range;
	const found: { pos: number; id: string }[] = [];
	tr.doc.nodesBetween(Math.max(0, from - 1), Math.min(tr.doc.content.size, to + 1), (node, pos) => {
		if (!node.isTextblock) return true;
		if (node.childCount === 0 || suggestionOf(node)?.removed || suggestionOf(node)?.added) return false;
		if (kindAround(tr.doc.resolve(pos + 1)) !== 'live') return false;
		const ids = new Set<string>();
		let all = true;
		node.forEach((child) => {
			const m = child.marks.find((x) => x.type.name === 'suggest_removed');
			if (m) ids.add(m.attrs.id as string);
			else all = false;
		});
		if (all && ids.size === 1) found.push({ pos, id: [...ids][0] });
		return false;
	});
	for (const { pos, id } of found) {
		const node = tr.doc.nodeAt(pos)!;
		tr.removeMark(pos, pos + node.nodeSize, tr.doc.type.schema.marks.suggest_removed);
		tr.setNodeAttribute(pos, 'suggest', { removed: id });
	}
}

/** the stretch of the recorded document the transaction's steps touched */
function changedRange(tr: Transaction): { from: number; to: number } | null {
	let from = Infinity;
	let to = -Infinity;
	tr.steps.forEach((step, i) => {
		const rest = tr.mapping.slice(i + 1);
		const at = step as unknown as { from?: number; to?: number; pos?: number };
		const a = at.from ?? at.pos;
		if (a === undefined) return;
		const b = at.to ?? a;
		const map = step.getMap();
		from = Math.min(from, rest.map(map.map(a, -1), -1));
		to = Math.max(to, rest.map(map.map(b, 1), 1));
	});
	return from > to ? null : { from, to };
}

function markOfAllWords(chip: PMNode): Mark | null {
	let found: Mark | null = null;
	let all = true;
	chip.descendants((n) => {
		if (!n.isText) return true;
		const m = n.marks.find((x) => x.type.name === 'suggest_added' || x.type.name === 'suggest_removed');
		if (!m || (found && !found.eq(m))) all = false;
		else found = m;
		return false;
	});
	return all ? found : null;
}

/** a formula chip marked whole holds no marks of its own inside, as a build from the file and its log draws it */
export function chipMarksWhole(tr: Transaction): void {
	const range = changedRange(tr);
	if (!range) return;
	const schema = tr.doc.type.schema;
	const chips: { from: number; to: number }[] = [];
	const marked: { pos: number; mark: Mark }[] = [];
	tr.doc.nodesBetween(Math.max(0, range.from - 1), Math.min(tr.doc.content.size, range.to + 1), (node, pos) => {
		if (!node.isInline || node.isText) return true;
		if (!node.childCount) return false;
		// a mark put on a range reaches the words inside a chip, never the chip
		const inner = isAdded(node.marks) || isRemoved(node.marks) ? null : markOfAllWords(node);
		if (inner) marked.push({ pos, mark: inner });
		if (inner || isAdded(node.marks) || isRemoved(node.marks)) chips.push({ from: pos + 1, to: pos + node.nodeSize - 1 });
		return false;
	});
	for (const { pos, mark } of marked) tr.addNodeMark(pos, mark);
	for (const c of chips) {
		tr.removeMark(c.from, c.to, schema.marks.suggest_added);
		tr.removeMark(c.from, c.to, schema.marks.suggest_removed);
	}
}
