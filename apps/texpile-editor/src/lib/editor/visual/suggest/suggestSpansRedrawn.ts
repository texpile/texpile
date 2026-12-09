// a keystroke in a long paper reads the suggestions of the blocks it changed; the rest keep theirs
import type { Node as PMNode } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { suggestionSpans, type SuggestionSpan } from './suggestView';

/** the top-level blocks around `from` to `to`, as positions */
function blocksAround(doc: PMNode, from: number, to: number): { from: number; to: number } {
	let a = 0;
	let b = doc.content.size;
	doc.forEach((block, offset) => {
		const end = offset + block.nodeSize;
		if (end < from) a = end;
		if (offset > to && b === doc.content.size) b = offset;
	});
	return { from: a, to: b };
}

/** the suggestions' stretches after `tr`, and the ones read afresh between `from` and `to`; null when nothing changed */
export function spansRedrawn(
	tr: Transaction,
	was: readonly SuggestionSpan[]
): { ranges: SuggestionSpan[]; fresh: SuggestionSpan[]; from: number; to: number } | null {
	const start = tr.before.content.findDiffStart(tr.doc.content);
	const end = tr.before.content.findDiffEnd(tr.doc.content);
	if (start == null || !end) return null;
	const lag = Math.max(0, start - Math.min(end.a, end.b));
	const shift = tr.doc.content.size - tr.before.content.size;
	let { from, to } = blocksAround(tr.doc, start, end.b + lag);
	// a stretch the change reaches into is read again whole
	for (;;) {
		const toWas = to - shift;
		let a = from;
		let b = to;
		for (const s of was) {
			if (s.to < from || s.from > toWas) continue;
			a = Math.min(a, s.from);
			b = Math.max(b, s.to + shift);
		}
		if (a === from && b === to) break;
		({ from, to } = blocksAround(tr.doc, a, b));
	}
	const toWas = to - shift;
	const fresh = suggestionSpans(tr.doc, from, to);
	const ranges = [
		...was.filter((s) => s.to < from),
		...fresh,
		...was.filter((s) => s.from > toWas).map((s) => ({ ...s, from: s.from + shift, to: s.to + shift }))
	];
	return { ranges, fresh, from, to };
}
