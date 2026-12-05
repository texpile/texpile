export type ScratchPadEdit = { from: number; to: number; insert: string };

/** the one stretch that differs between two texts, or null when they are the same */
export function editBetween(before: string, after: string): ScratchPadEdit | null {
	if (before === after) return null;
	let start = 0;
	const max = Math.min(before.length, after.length);
	while (start < max && before[start] === after[start]) start++;
	let end = 0;
	while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
	return { from: start, to: before.length - end, insert: after.slice(start, after.length - end) };
}

export function applyEdit(text: string, { from, to, insert }: ScratchPadEdit): string {
	const a = Math.max(0, Math.min(from, text.length));
	return text.slice(0, a) + insert + text.slice(Math.max(a, Math.min(to, text.length)));
}

/** `x` made on the same text as `c`, moved to apply after it. `cFirst`: two inserts at one place put c's first.
 *  x never deletes what c wrote */
export function editAfter(x: ScratchPadEdit, c: ScratchPadEdit, cFirst: boolean): ScratchPadEdit {
	const grow = c.insert.length - (c.to - c.from);
	const cEnd = c.from + c.insert.length;
	function start(p: number): number {
		if (p < c.from) return p;
		if (p > c.to) return p + grow;
		if (c.from === c.to) return cFirst ? cEnd : p;
		return p === c.from ? p : cEnd;
	}
	function end(p: number): number {
		if (p <= c.from) return p;
		return p > c.to ? p + grow : c.from;
	}
	const from = start(x.from);
	return { from, to: x.from === x.to ? from : Math.max(from, end(x.to)), insert: x.insert };
}

/** a list of edits and one more made on the same text: each moved past the other */
export function editsPast(edits: ScratchPadEdit[], other: ScratchPadEdit, otherFirst: boolean): [ScratchPadEdit[], ScratchPadEdit] {
	let moved = other;
	const past = edits.map((edit) => {
		const next = editAfter(edit, moved, otherFirst);
		moved = editAfter(moved, edit, !otherFirst);
		return next;
	});
	return [past, moved];
}
