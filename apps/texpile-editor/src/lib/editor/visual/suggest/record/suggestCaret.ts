// words and blocks a suggestion took out are read-only: the caret goes in them, an edit there is dropped
import type { Node as PMNode, ResolvedPos } from 'prosemirror-model';
import { NodeSelection, Plugin, Selection, TextSelection, type EditorState, type Transaction } from 'prosemirror-state';
import {
	AddMarkStep,
	AddNodeMarkStep,
	AttrStep,
	RemoveMarkStep,
	RemoveNodeMarkStep,
	ReplaceAroundStep,
	ReplaceStep,
	type Step
} from 'prosemirror-transform';
import type { EditorView } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import type { Command } from 'prosemirror-state';
import { inlineKind, kindAround } from './suggestKinds';
import { suggestionOf, takenOut } from '../suggestSchema';

function removedInline(node: PMNode | null | undefined, $pos: ResolvedPos): boolean {
	return !!node?.isInline && inlineKind(node, $pos) === 'removed';
}

/** the run of taken-out words in the textblock that holds `pos`, edges included */
function runAround($pos: ResolvedPos, pos: number = $pos.pos): { from: number; to: number } {
	const start = $pos.start();
	let run: { from: number; to: number } | null = null;
	let found = { from: pos, to: pos };
	$pos.parent.forEach((node, offset) => {
		const from = start + offset;
		const to = from + node.nodeSize;
		if (!removedInline(node, $pos)) {
			run = null;
			return;
		}
		run = run ? { from: run.from, to } : { from, to };
		if (run.from <= pos && pos <= run.to) found = { ...run };
	});
	return found;
}

function insideRun($pos: ResolvedPos): boolean {
	return removedInline($pos.nodeBefore, $pos) && removedInline($pos.nodeAfter, $pos);
}

function outermostRemoved($pos: ResolvedPos): number {
	for (let d = 1; d <= $pos.depth; d++) if (suggestionOf($pos.node(d))?.removed) return d;
	return 0;
}

// the nearest place in words of the file's own from `pos` the way `dir` goes, past every block taken out
function liveFrom(doc: PMNode, pos: number, dir: number): number | null {
	let $at = doc.resolve(pos);
	for (;;) {
		const found = Selection.findFrom($at, dir, true);
		if (!found) return null;
		const outer = outermostRemoved(found.$head);
		if (!outer) return found.head;
		$at = doc.resolve(dir < 0 ? found.$head.before(outer) : found.$head.after(outer));
	}
}

function placeOutside(doc: PMNode, pos: number, dir: number): number {
	const $pos = doc.resolve(pos);
	const outer = outermostRemoved($pos);
	if (outer) {
		const back = liveFrom(doc, $pos.before(outer), -1);
		const ahead = liveFrom(doc, $pos.after(outer), 1);
		const to = dir < 0 ? (back ?? ahead) : (ahead ?? back);
		return to === null ? pos : placeOutside(doc, to, to === back ? -1 : 1);
	}
	if (!$pos.parent.isTextblock || !insideRun($pos)) return pos;
	const run = runAround($pos);
	if (dir < 0) return run.from;
	if (dir > 0) return run.to;
	return pos - run.from <= run.to - pos ? run.from : run.to;
}

/** where typing at `pos` goes: out of words and blocks taken out, the way `dir` goes; null with nowhere to go */
export function typingPlace(doc: PMNode, pos: number, dir: number): number | null {
	const to = placeOutside(doc, pos, dir);
	const $to = doc.resolve(to);
	return outermostRemoved($to) || ($to.parent.isTextblock && insideRun($to)) ? null : to;
}

/** `sel` with its ends moved out of taken-out words, the way `dir` was going (0: the nearer edge) */
export function avoidRemoved(doc: PMNode, sel: Selection, dir: number): Selection {
	if (sel instanceof NodeSelection) {
		const inside = sel.node.isInline
			? removedInline(sel.node, sel.$from)
			: !!suggestionOf(sel.node)?.removed || kindAround(sel.$from) === 'removed';
		if (!inside) return sel;
		if (sel.node.isInline) return TextSelection.near(doc.resolve(placeOutside(doc, sel.from, dir || 1)), dir || 1);
		const back = dir < 0;
		const to = liveFrom(doc, back ? sel.from : sel.to, back ? -1 : 1) ?? liveFrom(doc, back ? sel.to : sel.from, back ? 1 : -1);
		return to === null ? sel : TextSelection.create(doc, to);
	}
	if (!(sel instanceof TextSelection)) return sel;
	const head = placeOutside(doc, sel.head, dir);
	const anchor = sel.empty ? head : placeOutside(doc, sel.anchor, dir);
	if (head === sel.head && anchor === sel.anchor) return sel;
	return TextSelection.create(doc, anchor, head);
}

/** whether everything from `from` to `to` is words or blocks a suggestion took out; at one place, whether that place is
 *  inside them */
function allRemoved(doc: PMNode, from: number, to: number): boolean {
	const $from = doc.resolve(from);
	if (from === to) return !!outermostRemoved($from) || ($from.parent.isTextblock && insideRun($from));
	let all = true;
	doc.nodesBetween(from, to, (node, pos) => {
		if (!all) return false;
		if (suggestionOf(node)?.removed) return false;
		if (node.isInline) all = removedInline(node, doc.resolve(pos));
		return all;
	});
	return all;
}

// Backspace just after taken-out words, or Delete just before them, would reach into them
function reachesRemoved(state: EditorState, dir: -1 | 1): boolean {
	const sel = state.selection;
	if (!sel.empty) return allRemoved(state.doc, sel.from, sel.to);
	const $head = sel.$head;
	if (allRemoved(state.doc, $head.pos, $head.pos)) return true;
	if (removedInline(dir < 0 ? $head.nodeBefore : $head.nodeAfter, $head)) return true;
	if (!$head.parent.isTextblock) return false;
	const atEdge = dir < 0 ? $head.parentOffset === 0 : $head.parentOffset === $head.parent.content.size;
	if (!atEdge) return false;
	const $out = state.doc.resolve(dir < 0 ? $head.before() : $head.after());
	const next = dir < 0 ? $out.nodeBefore : $out.nodeAfter;
	return !!next && kindAround(state.doc.resolve(dir < 0 ? $out.pos - 1 : $out.pos + 1)) === 'removed';
}

// Louis 2026-12-09: an edit in deleted text is dropped and the caret goes past the deleted text, with no note
function refused(view: EditorView): true {
	const { state } = view;
	const sel = state.selection;
	const to = placeOutside(state.doc, sel.to, 1);
	if (to !== sel.head || !sel.empty) view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, to)).scrollIntoView());
	return true;
}

function refuseInRemoved(dir: -1 | 1): Command {
	return (state, _dispatch, view) => (view && reachesRemoved(state, dir) ? refused(view) : false);
}

function inRemoved(state: EditorState): boolean {
	return allRemoved(state.doc, state.selection.from, state.selection.to);
}

export function suggestCaretPlugins(): Plugin[] {
	return [
		keymap({
			Backspace: refuseInRemoved(-1),
			Delete: refuseInRemoved(1),
			Enter: (state, _dispatch, view) => (view && inRemoved(state) ? refused(view) : false)
		}),
		new Plugin({
			props: {
				handleTextInput: (view) => (inRemoved(view.state) ? refused(view) : false),
				handlePaste: (view) => (inRemoved(view.state) ? refused(view) : false),
				handleDrop: (view, event) => {
					const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
					return !!at && allRemoved(view.state.doc, at.pos, at.pos) && refused(view);
				}
			}
		})
	];
}

export function insideTakenOut(doc: PMNode, from: number, to: number): boolean {
	const $from = doc.resolve(from);
	const depth = $from.sharedDepth(to);
	for (let d = 1; d <= depth; d++) if (takenOut($from.node(d))) return true;
	if (from === to) return false;
	let removed = false;
	let all = true;
	doc.nodesBetween(from, to, (node, pos) => {
		if (!all) return false;
		if (suggestionOf(node)?.removed) {
			removed = true;
			return false;
		}
		if (!node.isInline) return true;
		all = removedInline(node, doc.resolve(pos));
		removed ||= all;
		return false;
	});
	return all && removed;
}

function stepRange(step: Step, doc: PMNode): { from: number; to: number } | null {
	if (step instanceof ReplaceStep || step instanceof ReplaceAroundStep || step instanceof AddMarkStep || step instanceof RemoveMarkStep)
		return { from: step.from, to: step.to };
	if (step instanceof AttrStep || step instanceof AddNodeMarkStep || step instanceof RemoveNodeMarkStep) {
		const node = doc.nodeAt(step.pos);
		return node ? { from: step.pos, to: step.pos + node.nodeSize } : null;
	}
	return null;
}

/** an edit that reaches only into what a suggestion took out: a chip's panel, a formula, a cell of a deleted table */
export function editsTakenOut(tr: Transaction): boolean {
	return tr.steps.some((step, i) => {
		const range = stepRange(step, tr.docs[i]);
		return !!range && insideTakenOut(tr.docs[i], range.from, range.to);
	});
}
