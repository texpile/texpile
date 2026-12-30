// comments in the blocks a collaborator's change redraws: the document's mapping drops them, so they go through the file
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import type { SourceMap } from '$lib/editor/visual/sourceSpans';
import { PENDING_ID, pmCommentsKey, sourceAnchorFor } from '$lib/editor/visual/extensions/pmComments';
import { pmRangeOf } from '$lib/editor/visual/extensions/pmCommentsResolve';
import { changeNear, type NearChange } from './caretPatch';

type Range = { from: number; to: number };
type PatchedTexts = { oldMap: SourceMap; newMap: SourceMap; oldSource: string; newSource: string };

export function carryComments(state: EditorState, tr: Transaction, parsed: PMNode, texts: PatchedTexts): void {
	const held = pmCommentsKey.getState(state);
	if (!held) return;
	const ranges = held.ranges.map((r): [string, Range] => [r.id, r]);
	if (held.pending) ranges.push([PENDING_ID, held.pending]);
	const carried = new Map<string, Range>();
	for (const [id, r] of ranges) {
		if (r.to <= r.from) continue;
		if (!tr.mapping.mapResult(r.from, 1).deletedAcross && !tr.mapping.mapResult(r.to, -1).deletedAcross) continue;
		const at = throughFile(state.doc, r, parsed, tr.doc, texts);
		if (at) carried.set(id, at);
	}
	if (carried.size > 0) tr.setMeta(pmCommentsKey, { type: 'carried', ranges: carried });
}

function throughFile(doc: PMNode, r: Range, parsed: PMNode, patched: PMNode, t: PatchedTexts): Range | null {
	const was = sourceAnchorFor(doc, t.oldMap, t.oldSource, r.from, r.to);
	if (!was) return null;
	const first = doc.resolve(r.from).index(0);
	const last = doc.resolve(r.to).index(0);
	const atStart = changeNear(doc, first, t.oldMap, t.oldSource, t.newSource);
	const atEnd = first === last ? atStart : changeNear(doc, last, t.oldMap, t.oldSource, t.newSource);
	if (!atStart || !atEnd) return null;
	const from = carriedStart(was.start, was.end, atStart.changes) + atStart.shift;
	const to = carriedEnd(was.end, atEnd.changes) + atEnd.shift;
	const at = to > from ? pmRangeOf(parsed, t.newMap, from, to) : null;
	if (!at) return null;
	// the block being typed in may be longer than the parse's, which moves what is after it
	const words = parsed.textBetween(at.from, at.to, '\n', '￼');
	const longer = patched.content.size - parsed.content.size;
	for (const by of longer ? [0, longer] : [0]) {
		const moved = { from: at.from + by, to: at.to + by };
		if (moved.from < 0 || moved.to > patched.content.size) continue;
		if (patched.textBetween(moved.from, moved.to, '\n', '￼') === words) return moved;
	}
	return null;
}

// words typed at a comment's edge stay out of it, and words put in place of its own are in it
function carriedStart(start: number, end: number, changes: NearChange[]): number {
	let by = 0;
	for (const c of changes) {
		const stop = c.oldIndex + c.remove;
		if (start < c.oldIndex) break;
		if (start === c.oldIndex && c.remove > 0 && stop <= end) break;
		if (start < stop) return start + by + stop - start + c.insert.length - c.remove;
		by += c.insert.length - c.remove;
	}
	return start + by;
}

function carriedEnd(end: number, changes: NearChange[]): number {
	let by = 0;
	for (const c of changes) {
		if (end <= c.oldIndex) break;
		if (end < c.oldIndex + c.remove) return c.oldIndex + by;
		by += c.insert.length - c.remove;
	}
	return end + by;
}
