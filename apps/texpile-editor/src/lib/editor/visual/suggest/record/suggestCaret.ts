// words and blocks a suggestion took out are read-only: the caret stands before or after them, never in them
import type { Node as PMNode, ResolvedPos } from 'prosemirror-model';
import { NodeSelection, Plugin, Selection, TextSelection, type EditorState } from 'prosemirror-state';
import { keymap } from 'prosemirror-keymap';
import type { Command } from 'prosemirror-state';
import { inlineKind, kindAround } from './suggestKinds';
import { suggestionOf } from '../suggestSchema';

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

// Backspace and Delete step over taken-out words to the next words of the file's own
function skipRemoved(dir: -1 | 1): Command {
	return (state, dispatch) => {
		const sel = state.selection;
		if (!(sel instanceof TextSelection) || !sel.empty) return false;
		const $head = sel.$head;
		const beside = dir < 0 ? $head.nodeBefore : $head.nodeAfter;
		if (removedInline(beside, $head)) {
			const run = runAround($head);
			dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, dir < 0 ? run.from : run.to)));
			// the key goes on to delete from the new place
			return false;
		}
		const atEdge = dir < 0 ? $head.parentOffset === 0 : $head.parentOffset === $head.parent.content.size;
		if (!atEdge) return false;
		const $out = state.doc.resolve(dir < 0 ? $head.before() : $head.after());
		const next = dir < 0 ? $out.nodeBefore : $out.nodeAfter;
		if (!next || kindAround(state.doc.resolve(dir < 0 ? $out.pos - 1 : $out.pos + 1)) !== 'removed') return false;
		const found = Selection.findFrom($out, dir, true);
		if (!found) return true;
		dispatch?.(state.tr.setSelection(avoidRemoved(state.doc, found, dir)).scrollIntoView());
		return true;
	};
}

function moved(before: EditorState, after: EditorState): number {
	return Math.sign(after.selection.head - before.selection.head);
}

export function suggestCaretPlugins(): Plugin[] {
	return [
		keymap({ Backspace: skipRemoved(-1), Delete: skipRemoved(1) }),
		new Plugin({
			appendTransaction(trs, before, after) {
				if (!trs.some((tr) => tr.selectionSet) || after.selection.eq(before.selection)) return null;
				const pointer = trs.some((tr) => tr.getMeta('pointer'));
				const sel = avoidRemoved(after.doc, after.selection, pointer ? 0 : moved(before, after));
				return sel === after.selection ? null : after.tr.setSelection(sel);
			}
		})
	];
}
