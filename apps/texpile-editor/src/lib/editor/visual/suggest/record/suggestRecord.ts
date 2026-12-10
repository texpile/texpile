// every edit in the visual editor goes through here: in Suggesting it becomes a suggestion in the document, and in
// either mode the words a suggestion took out stay where they are
import type { Node as PMNode } from 'prosemirror-model';
import { caretAt, caretPlace } from '../suggestCaretPlace';
import { NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { AddMarkStep, AttrStep, Mapping, RemoveMarkStep, ReplaceAroundStep, ReplaceStep, type Step } from 'prosemirror-transform';
import { isHistoryTransaction } from 'prosemirror-history';
import type { EditMode } from '$lib/comments/suggestCompare';
import { hasSuggestionSpecs, isRemoved, suggestionOf } from '../suggestSchema';
import { docHoldsSuggestions } from '../suggestStrip';
import { plainSlice, selfRenderedAt } from './suggestKinds';
import { editReplace, inlineOrSiblings, suggestReplace, type RecordContext } from './suggestReplace';
import { chipMarksWhole, suggestAsBlocks, suggestAttr, suggestFormat, suggestInside, wholeRemovedBlocks } from './suggestBlocks';
import { avoidRemoved } from './suggestCaret';

/** a transaction that is not the reader's edit: a parse patched in, a suggestion drawn, a collaborator's change */
export const KEEP_AS_IS = 'suggest-keep';

const recorded = new WeakSet<PMNode>();

/** the document came from the reader's own edit in the visual editor */
export function wasRecorded(doc: PMNode): boolean {
	return recorded.has(doc);
}

export type RecordSetup = RecordContext & { mode: () => EditMode };

function untouched(tr: Transaction): boolean {
	return !tr.docChanged || !!tr.getMeta(KEEP_AS_IS) || !!tr.getMeta('collabRemotePatch');
}

function copyMeta(from: Transaction, to: Transaction): void {
	const meta = (from as unknown as { meta: Record<string, unknown> }).meta;
	for (const key of Object.keys(meta)) to.setMeta(key, meta[key]);
	if (from.storedMarksSet) to.setStoredMarks(from.storedMarks);
	if (from.scrolledIntoView) to.scrollIntoView();
}

// a step of the original as it applies to the document recorded so far
function rebase(tr: Transaction, i: number, out: Transaction): Step | null {
	const back = new Mapping();
	for (let j = i - 1; j >= 0; j--) back.appendMap(tr.steps[j].getMap().invert());
	const mapped = tr.steps[i].map(back);
	return mapped && mapped.map(out.mapping);
}

/** where the caret goes: after what was typed, before words a Backspace or a deleted range struck, after ones a Delete
 *  struck */
function caretAfter(
	state: EditorState,
	tr: Transaction,
	out: Transaction,
	last: { result: { removedFrom: number; removedTo: number; insertedTo: number }; step: ReplaceStep; at: number } | null
): Selection {
	const was = state.selection;
	if (last && tr.selection.empty) {
		const { result, step } = last;
		const typed = step.slice.size > 0;
		const after = out.steps.slice(last.at).reduce((m, s) => {
			m.appendMap(s.getMap());
			return m;
		}, new Mapping());
		if (typed) return TextSelection.create(out.doc, after.map(result.insertedTo, 1));
		const back = !was.empty || was.head === step.to;
		return TextSelection.create(out.doc, after.map(back ? result.removedFrom : result.removedTo, back ? -1 : 1));
	}
	// blocks taken out and put in again: the caret keeps its place in the new version's words
	if (tr.selection.empty) {
		const place = caretPlace(tr.doc, 0, tr.doc.content.size, tr.selection.head);
		const at = place ? caretAt(out.doc, 0, out.doc.content.size, place) : -1;
		if (at >= 0) return TextSelection.create(out.doc, at);
	}
	// a block selected where it was put in, as a drop by the block handle leaves it
	if (tr.selection instanceof NodeSelection) {
		const at = out.mapping.map(tr.mapping.invert().map(tr.selection.from, -1), -1);
		if (out.doc.nodeAt(at)?.type === tr.selection.node.type) return NodeSelection.create(out.doc, at);
	}
	const base = tr.selection.map(tr.docs[0] ?? state.doc, tr.mapping.invert());
	return base.map(out.doc, out.mapping);
}

/** an editor writing its node keeps the caret where it put it, inside the node; an inline formula keeps its node
 *  selected, which its editor holds */
function formulaCaret(tr: Transaction, out: Transaction): Selection | null {
	const inside = selfRenderedAt(tr.doc.resolve(tr.selection.head));
	if (!inside) return null;
	const step = tr.steps.length === 1 ? tr.steps[0] : null;
	const first = out.steps[0];
	const inPlace = step instanceof ReplaceStep && first instanceof ReplaceStep && first.from === step.from && first.to === step.to;
	if (inPlace && inside.node.isBlock) return tr.selection.map(out.doc, out.mapping.slice(1));
	// the edited copy stands after the old one, struck
	const near = out.mapping.map(tr.mapping.invert().map(inside.pos, -1), -1);
	let found = -1;
	out.doc.nodesBetween(near, Math.min(out.doc.content.size, near + 4 * inside.node.nodeSize + 256), (n, pos) => {
		if (pos >= near && n.type === inside.node.type && n.content.eq(inside.node.content) && !isRemoved(n.marks) && !suggestionOf(n)?.removed)
			found = pos;
		return found < 0;
	});
	if (found < 0) return null;
	return inside.node.type.name === 'inline_math'
		? NodeSelection.create(out.doc, found)
		: TextSelection.create(out.doc, found + tr.selection.head - inside.pos);
}

// a chip's settings written by its popup (setNodeMarkup): the chip changes, its paragraph stays
function rewritesInlineNode(doc: PMNode, step: Step): boolean {
	if (!(step instanceof ReplaceAroundStep) || step.slice.content.childCount !== 1) return false;
	const node = doc.nodeAt(step.from);
	return !!node?.isInline && step.to === step.from + node.nodeSize && step.slice.content.firstChild!.isInline;
}

/** the transaction as the editor records it: unchanged in Editing when nothing is suggested */
export function recordTransaction(state: EditorState, tr: Transaction, setup: RecordSetup): Transaction {
	if (untouched(tr) || !hasSuggestionSpecs(state.schema)) return tr;
	// an undo or redo takes the document back to one already recorded
	if (isHistoryTransaction(tr)) {
		recorded.add(tr.doc);
		return tr;
	}
	const mode = setup.mode();
	if (mode === 'editing' && !docHoldsSuggestions(state.doc)) {
		recorded.add(tr.doc);
		return tr;
	}
	const out = state.tr;
	let last: Parameters<typeof caretAfter>[3] = null;
	tr.steps.forEach((_original, i) => {
		const step = rebase(tr, i, out);
		if (!step) return;
		if (step instanceof ReplaceStep) {
			const slice = plainSlice(step.slice);
			if (mode === 'editing') {
				last = { result: editReplace(out, step.from, step.to, slice), step, at: out.steps.length };
				return;
			}
			const inside = selfRenderedAt(out.doc.resolve(step.from));
			if (inside && inside.pos + inside.node.nodeSize >= step.to) {
				last = null;
				suggestInside(out, new ReplaceStep(step.from, step.to, slice), inside.pos, setup.newId());
				return;
			}
			if (inlineOrSiblings(out.doc, step.from, step.to)) {
				const result = suggestReplace(out, step.from, step.to, slice, setup);
				last = { result, step, at: out.steps.length };
				return;
			}
			last = null;
			suggestAsBlocks(out, new ReplaceStep(step.from, step.to, slice), setup.newId());
			return;
		}
		last = null;
		if (mode === 'editing') out.maybeStep(step);
		else if (step instanceof AttrStep) suggestAttr(out, step, setup.newId());
		else if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) suggestFormat(out, step, setup.newId());
		else if (rewritesInlineNode(out.doc, step)) suggestInside(out, step, (step as ReplaceAroundStep).from, setup.newId());
		else suggestAsBlocks(out, step, setup.newId());
	});
	if (mode === 'suggesting') {
		wholeRemovedBlocks(out);
		chipMarksWhole(out);
	}
	copyMeta(tr, out);
	if (tr.selectionSet || out.docChanged) {
		try {
			const caret = formulaCaret(tr, out) ?? caretAfter(state, tr, out, last);
			out.setSelection(avoidRemoved(out.doc, caret, 1));
		} catch {
			out.setSelection(Selection.near(out.doc.resolve(Math.min(out.doc.content.size, state.selection.head))));
		}
	}
	recorded.add(out.doc);
	return out;
}
