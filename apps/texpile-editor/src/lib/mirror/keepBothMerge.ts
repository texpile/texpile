import { diskEdits, type MergeEdit } from '$lib/files/sync/diskMerge';

/** the disk's changes as edits on the loaded text when they touch other words than the loaded text's own changes,
 *  insertions at the same place included; null when both changed the same words */
export function keepBothMerge(disk: string, common: string | null, memory: string): MergeEdit[] | null {
	if (common === null) return null;
	const mine = diskEdits(common, memory);
	const out: MergeEdit[] = [];
	for (const theirs of diskEdits(common, disk)) {
		let shift = 0;
		for (const edit of mine) {
			if (edit.from < theirs.to && theirs.from < edit.to) return null;
			if (edit.to <= theirs.from) shift += edit.insert.length - (edit.to - edit.from);
		}
		out.push({ from: theirs.from + shift, to: theirs.to + shift, insert: theirs.insert });
	}
	return out;
}
