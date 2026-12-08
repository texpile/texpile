// a replace in Suggesting: the file's words it takes out stay, struck; what it puts in is marked as added
import type { Node as PMNode, Slice } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { addedMark, removedMark, suggestionOf } from '../suggestSchema';
import { inlineKind, kindAround, ownRunId } from './suggestKinds';
import { typingPlace } from './suggestCaret';

export type RecordContext = { mine: (id: string) => boolean; newId: () => string };

/** where the change landed in the new document: its old words and what it put in */
export type ReplaceResult = { removedFrom: number; removedTo: number; insertedTo: number; id: string };

type Range = { from: number; to: number };

/** a deletion that stays inside one textblock, or runs across sibling textblocks of one parent */
export function inlineOrSiblings(doc: PMNode, from: number, to: number): boolean {
	const $from = doc.resolve(from);
	const $to = doc.resolve(to);
	if (!$from.parent.isTextblock || !$to.parent.isTextblock) return from === to && $from.parent.isTextblock;
	if ($from.sameParent($to)) return true;
	if ($from.depth !== $to.depth || $from.node($from.depth - 1) !== $to.node($to.depth - 1)) return false;
	// every block between is a whole sibling
	return true;
}

function setSuggest(tr: Transaction, pos: number, change: Record<string, string>): void {
	const node = tr.doc.nodeAt(pos);
	if (node) tr.setNodeAttribute(pos, 'suggest', { ...(suggestionOf(node) ?? {}), ...change });
}

/** marks the file's words in `from`..`to` taken out, and really deletes what a suggestion had put in */
function takeOut(tr: Transaction, from: number, to: number, id: string): Range {
	const doc = tr.doc;
	const schema = doc.type.schema;
	const struck: Range[] = [];
	const gone: Range[] = [];
	const wholeOut: number[] = [];
	const joins: number[] = [];
	// what earlier suggestions took out inside the range joins this one, so no suggestion holds another
	const earlier: Range[] = [];
	const earlierBlocks: number[] = [];
	doc.nodesBetween(from, to, (node, pos) => {
		if (node.isBlock && pos >= from && pos + node.nodeSize <= to) {
			const s = suggestionOf(node);
			if (s?.removed) {
				if (s.removed !== id) earlierBlocks.push(pos);
				return false;
			}
			if (s?.added) {
				gone.push({ from: pos, to: pos + node.nodeSize });
				return false;
			}
			if (!node.isTextblock || node.content.size === 0 || node.isAtom) {
				wholeOut.push(pos);
				return false;
			}
		}
		if (node.isTextblock && pos + node.nodeSize - 1 >= from && pos + node.nodeSize <= to && !suggestionOf(node)?.removed) {
			const whole = pos >= from && pos + node.nodeSize <= to;
			if (!whole) joins.push(pos);
		}
		if (!node.isInline) return true;
		const a = Math.max(pos, from);
		const b = Math.min(pos + node.nodeSize, to);
		if (b <= a) return false;
		const kind = inlineKind(node, doc.resolve(pos));
		if (kind === 'added') gone.push({ from: a, to: b });
		else if (kind === 'live') struck.push({ from: a, to: b });
		else if (kindAround(doc.resolve(pos)) === 'live' && a > from && b < to) earlier.push({ from: a, to: b });
		return false;
	});
	if (struck.length || wholeOut.length || joins.length) {
		struck.push(...earlier);
		wholeOut.push(...earlierBlocks);
	}
	// a textblock covered whole goes as a block, its break with it
	doc.nodesBetween(from, to, (node, pos) => {
		if (node.isTextblock && pos >= from && pos + node.nodeSize <= to && !suggestionOf(node)) {
			if (!wholeOut.includes(pos)) wholeOut.push(pos);
			return false;
		}
		return !node.isTextblock;
	});
	for (const pos of joins) if (!wholeOut.includes(pos)) setSuggest(tr, pos, { joined: id });
	for (const pos of wholeOut) setSuggest(tr, pos, { removed: id });
	for (const r of struck) {
		if (wholeOut.some((p) => r.from > p && r.to < p + doc.nodeAt(p)!.nodeSize)) continue;
		tr.addMark(r.from, r.to, removedMark(schema, id));
	}
	const start = tr.steps.length;
	for (const r of [...gone].sort((x, y) => y.from - x.from)) tr.delete(r.from, r.to);
	const after = tr.steps.slice(start).map((s) => s.getMap());
	function mapped(pos: number, assoc: number): number {
		return after.reduce((p, m) => m.map(p, assoc), pos);
	}
	return { from: mapped(from, -1), to: mapped(to, 1) };
}

/** puts `slice` in at `at`, marked as added unless it lands in a block that is new already */
function putIn(tr: Transaction, at: number, slice: Slice, id: string): number {
	if (slice.size === 0) return at;
	const schema = tr.doc.type.schema;
	tr.replace(at, at, slice);
	const end = tr.steps[tr.steps.length - 1].getMap().map(at, 1);
	const doc = tr.doc;
	const wholeIn: number[] = [];
	const splits: number[] = [];
	doc.nodesBetween(at, end, (node, pos) => {
		if (node.isBlock && pos >= at && pos + node.nodeSize <= end) {
			wholeIn.push(pos);
			return false;
		}
		if (node.isTextblock) {
			// a textblock whose start is new and whose words are all new is a new block
			const contentEnd = pos + node.nodeSize - 1;
			if (pos >= at && contentEnd <= end && kindAround(doc.resolve(pos + 1)) !== 'added') wholeIn.push(pos);
			else if (contentEnd >= at && contentEnd < end) splits.push(pos);
			return !wholeIn.includes(pos);
		}
		if (!node.isInline) return true;
		const a = Math.max(pos, at);
		const b = Math.min(pos + node.nodeSize, end);
		if (b > a && kindAround(doc.resolve(pos)) === 'live') tr.addMark(a, b, addedMark(schema, id));
		return false;
	});
	// a break beside a new block is that block's
	for (const pos of splits) {
		const next = pos + doc.nodeAt(pos)!.nodeSize;
		if (!wholeIn.includes(pos) && !wholeIn.includes(next)) setSuggest(tr, pos, { split: id });
	}
	for (const pos of wholeIn) {
		const node = tr.doc.nodeAt(pos);
		if (!node || kindAround(tr.doc.resolve(pos + 1)) === 'added') continue;
		setSuggest(tr, pos, { added: id });
		if (node.isTextblock && node.content.size) tr.removeMark(pos + 1, pos + node.nodeSize - 1, schema.marks.suggest_added);
	}
	return end;
}

// typing with no words of the file's own anywhere: a new paragraph after the blocks taken out holds it
function newBlockAfter(tr: Transaction, pos: number, id: string): number {
	const $pos = tr.doc.resolve(pos);
	let depth = $pos.depth;
	for (let d = 1; d <= $pos.depth; d++)
		if (suggestionOf($pos.node(d))?.removed) {
			depth = d;
			break;
		}
	const after = depth > 0 ? $pos.after(depth) : pos;
	tr.insert(after, tr.doc.type.schema.nodes.paragraph.create({ suggest: { added: id } }));
	return after + 1;
}

/** the reader's run that a change at `from`..`to` joins, or a new suggestion */
function idFor(doc: PMNode, from: number, to: number, hasDeletion: boolean, ctx: RecordContext): string {
	const $from = doc.resolve(from);
	const before = ownRunId($from.nodeBefore, ctx.mine, hasDeletion ? ['removed'] : ['removed', 'added']);
	const after = hasDeletion ? ownRunId(doc.resolve(to).nodeAfter, ctx.mine, ['removed']) : null;
	return before ?? after ?? ctx.newId();
}

/** a replace of `from`..`to` with `slice` in Suggesting, on the document as recorded so far */
export function suggestReplace(tr: Transaction, from: number, to: number, slice: Slice, ctx: RecordContext): ReplaceResult {
	const id = idFor(tr.doc, from, to, to > from, ctx);
	const kept = to > from ? takeOut(tr, from, to, id) : { from, to };
	if (slice.size === 0) return { removedFrom: kept.from, removedTo: kept.to, insertedTo: kept.to, id };
	const at = typingPlace(tr.doc, kept.to, 1) ?? newBlockAfter(tr, kept.to, id);
	const insertedTo = putIn(tr, at, slice, id);
	return { removedFrom: kept.from, removedTo: kept.to, insertedTo, id };
}

/** a replace in Editing: the words a suggestion took out stay, everything else goes as asked */
export function editReplace(tr: Transaction, from: number, to: number, slice: Slice): ReplaceResult {
	const keep: Range[] = [];
	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (node.isBlock && suggestionOf(node)?.removed) {
			keep.push({ from: pos, to: pos + node.nodeSize });
			return false;
		}
		if (node.isInline && inlineKind(node, tr.doc.resolve(pos)) === 'removed')
			keep.push({ from: Math.max(pos, from), to: Math.min(pos + node.nodeSize, to) });
		return !node.isInline;
	});
	if (keep.length === 0 || !tr.doc.resolve(from).sameParent(tr.doc.resolve(to))) {
		tr.replace(from, to, slice);
		const end = tr.steps.length ? tr.steps[tr.steps.length - 1].getMap().map(to, 1) : to;
		return { removedFrom: from, removedTo: from, insertedTo: end, id: '' };
	}
	// the words between the kept runs go, back to front so the positions hold
	const cuts: Range[] = [];
	let at = from;
	for (const k of keep) {
		if (k.from > at) cuts.push({ from: at, to: k.from });
		at = Math.max(at, k.to);
	}
	if (to > at) cuts.push({ from: at, to });
	const start = tr.steps.length;
	for (const c of cuts.reverse()) tr.delete(c.from, c.to);
	const end = tr.steps.slice(start).reduce((p, s) => s.getMap().map(p, 1), to);
	if (slice.size) tr.replace(end, end, slice);
	const insertedTo = slice.size ? tr.steps[tr.steps.length - 1].getMap().map(end, 1) : end;
	return { removedFrom: end, removedTo: end, insertedTo, id: '' };
}
