import type * as Y from 'yjs';
import type { MergeEdit } from '$lib/mirror/textEdits';
import { appendComponent, isDelete, isInsert, type OtComponent, type OtOp } from './otOp';
import { storableText, unstorableSpans, type OverleafRewriteKind } from './overleafText';

type TextDeltaPart = { insert?: string | object; retain?: number; delete?: number };

/** a Y.Text change as one op; `before` is the text it changed */
export function deltaToOtOp(delta: readonly TextDeltaPart[], before: string): OtOp {
	const op: OtOp = [];
	let at = 0;
	let read = 0;
	for (const part of delta) {
		if (part.retain) {
			at += part.retain;
			read += part.retain;
		} else if (part.delete) {
			appendComponent(op, { p: at, d: before.slice(read, read + part.delete) });
			read += part.delete;
		} else if (typeof part.insert === 'string') {
			appendComponent(op, { p: at, i: part.insert });
			at += part.insert.length;
		} else if (part.insert !== undefined) {
			throw new Error('An embedded object cannot be stored in an Overleaf document.');
		}
	}
	return op;
}

export type StorableRewrite = { op: OtOp; kinds: OverleafRewriteKind[] };

/** rewrites what a just-made local op inserted that the server would store differently, in the Y.Text too;
 *  `op` must come from `deltaToOtOp`, so each insert still sits at its own position */
export function rewriteUnstorable(ytext: Y.Text, op: OtOp, origin: unknown): StorableRewrite {
	const fixes: { at: number; length: number; text: string }[] = [];
	const kinds = new Set<OverleafRewriteKind>();
	const out: OtOp = [];
	let shrink = 0;
	for (const component of op) {
		if (!isInsert(component)) {
			out.push({ ...component, p: component.p - shrink });
			continue;
		}
		const spans = unstorableSpans(component.i);
		for (const span of spans) {
			fixes.push({ at: component.p + span.at, length: span.length, text: span.text });
			kinds.add(span.kind);
		}
		const text = spans.length ? storableText(component.i) : component.i;
		out.push({ p: component.p - shrink, i: text });
		shrink += component.i.length - text.length;
	}
	if (!fixes.length) return { op, kinds: [] };
	ytext.doc!.transact(() => {
		for (const fix of fixes.reverse()) {
			ytext.delete(fix.at, fix.length);
			ytext.insert(fix.at, fix.text);
		}
	}, origin);
	return { op: out, kinds: [...kinds] };
}

export function applyOtOpToText(ytext: Y.Text, op: readonly OtComponent[]): void {
	for (const component of op) {
		if (isInsert(component)) ytext.insert(component.p, component.i);
		else if (isDelete(component)) ytext.delete(component.p, component.d.length);
	}
}

export function editsToOtOp(text: string, edits: readonly MergeEdit[]): OtOp {
	const op: OtOp = [];
	let shift = 0;
	for (const edit of edits) {
		const p = edit.from + shift;
		if (edit.to > edit.from) appendComponent(op, { p, d: text.slice(edit.from, edit.to) });
		if (edit.insert) appendComponent(op, { p, i: edit.insert });
		shift += edit.insert.length - (edit.to - edit.from);
	}
	return op;
}
