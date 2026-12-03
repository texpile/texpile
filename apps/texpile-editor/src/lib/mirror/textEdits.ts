import type * as Y from 'yjs';
import { diskEdits, type MergeEdit } from '$lib/files/sync/diskMerge';
import { spliceDiff } from '$lib/collab/spliceDiff';

export type { MergeEdit };

export function applyEdits(text: string, edits: readonly MergeEdit[]): string {
	let out = text;
	for (const edit of [...edits].reverse()) out = out.slice(0, edit.from) + edit.insert + out.slice(edit.to);
	return out;
}

/** word edits that turn `from` into `to` */
export function editsBetween(from: string, to: string): MergeEdit[] {
	const edits = diskEdits(from, to);
	if (applyEdits(from, edits) === to) return edits;
	const change = spliceDiff(from, to);
	return change ? [{ from: change.index, to: change.index + change.remove, insert: change.insert }] : [];
}

export function applyEditsToText(ytext: Y.Text, edits: readonly MergeEdit[]): void {
	for (const edit of [...edits].reverse()) {
		if (edit.to > edit.from) ytext.delete(edit.from, edit.to - edit.from);
		if (edit.insert) ytext.insert(edit.from, edit.insert);
	}
}
