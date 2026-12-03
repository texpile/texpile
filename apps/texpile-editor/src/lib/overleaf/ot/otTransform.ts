import { appendComponent, isDelete, isInsert, type OtComment, type OtComponent, type OtDelete, type OtOp } from './otOp';

// the server transforms a late op as `left`, so of two inserts at one place the later one ends up first
export type OtSide = 'left' | 'right';

export class OtTransformError extends Error {}

/** where a position lands after `by`; `afterInsert` puts it past an insert at the same place */
export function shiftPosition(position: number, by: OtComponent, afterInsert: boolean): number {
	if (isInsert(by)) return by.p < position || (by.p === position && afterInsert) ? position + by.i.length : position;
	if (isDelete(by)) {
		if (position <= by.p) return position;
		if (position <= by.p + by.d.length) return by.p;
		return position - by.d.length;
	}
	return position;
}

// what is left of a span of text after a delete that overlaps it
function cutSpan(p: number, text: string, cut: OtDelete): { p: number; text: string } {
	const cutEnd = cut.p + cut.d.length;
	let kept = p < cut.p ? text.slice(0, cut.p - p) : '';
	if (p + text.length > cutEnd) kept += text.slice(cutEnd - p);
	const from = Math.max(p, cut.p);
	const to = Math.min(p + text.length, cutEnd);
	if (text.slice(from - p, to - p) !== cut.d.slice(from - cut.p, to - cut.p)) {
		throw new OtTransformError('two ops delete different text at the same place');
	}
	return { p: shiftPosition(p, cut, false), text: kept };
}

function transformDelete(out: OtOp, c: OtDelete, other: OtComponent): void {
	if (isInsert(other)) {
		let rest = c.d;
		if (c.p < other.p) {
			appendComponent(out, { p: c.p, d: rest.slice(0, other.p - c.p) });
			rest = rest.slice(other.p - c.p);
		}
		if (rest) appendComponent(out, { p: c.p + other.i.length, d: rest });
	} else if (isDelete(other)) {
		if (c.p >= other.p + other.d.length) appendComponent(out, { p: c.p - other.d.length, d: c.d });
		else if (c.p + c.d.length <= other.p) appendComponent(out, { p: c.p, d: c.d });
		else {
			const kept = cutSpan(c.p, c.d, other);
			if (kept.text) appendComponent(out, { p: kept.p, d: kept.text });
		}
	} else {
		appendComponent(out, { p: c.p, d: c.d });
	}
}

function transformComment(out: OtOp, c: OtComment, other: OtComponent): void {
	if (isInsert(other)) {
		if (c.p < other.p && other.p < c.p + c.c.length) {
			const at = other.p - c.p;
			appendComponent(out, { p: c.p, c: c.c.slice(0, at) + other.i + c.c.slice(at), t: c.t });
		} else {
			appendComponent(out, { p: shiftPosition(c.p, other, true), c: c.c, t: c.t });
		}
	} else if (isDelete(other)) {
		if (c.p >= other.p + other.d.length) appendComponent(out, { p: c.p - other.d.length, c: c.c, t: c.t });
		else if (c.p + c.c.length <= other.p) appendComponent(out, { p: c.p, c: c.c, t: c.t });
		else {
			const kept = cutSpan(c.p, c.c, other);
			appendComponent(out, { p: kept.p, c: kept.text, t: c.t });
		}
	} else {
		appendComponent(out, { p: c.p, c: c.c, t: c.t });
	}
}

function transformComponentInto(out: OtOp, c: OtComponent, other: OtComponent, side: OtSide): void {
	if (isInsert(c)) appendComponent(out, { p: shiftPosition(c.p, other, side === 'right'), i: c.i });
	else if (isDelete(c)) transformDelete(out, c, other);
	else transformComment(out, c, other);
}

/** both ops against each other: `left` as if `right` came first and the other way round */
export function transformOtPair(left: readonly OtComponent[], right: readonly OtComponent[]): [OtOp, OtOp] {
	let leftNow: OtOp = [...left];
	const rightOut: OtOp = [];
	for (const original of right) {
		let component: OtComponent | null = original;
		const leftOut: OtOp = [];
		for (let k = 0; k < leftNow.length && component; k++) {
			const next: OtOp = [];
			transformComponentInto(leftOut, leftNow[k], component, 'left');
			transformComponentInto(next, component, leftNow[k], 'right');
			if (next.length === 1) {
				component = next[0];
				continue;
			}
			// the right component was deleted away or split in two
			const [leftRest, rightRest] = transformOtPair(leftNow.slice(k + 1), next);
			for (const rest of leftRest) appendComponent(leftOut, rest);
			for (const rest of rightRest) appendComponent(rightOut, rest);
			component = null;
		}
		if (component) appendComponent(rightOut, component);
		leftNow = leftOut;
	}
	return [leftNow, rightOut];
}

/** `op` rewritten to apply after `other`, both written against the same text */
export function transformOtOp(op: readonly OtComponent[], other: readonly OtComponent[], side: OtSide): OtOp {
	if (other.length === 0) return [...op];
	if (op.length === 1 && other.length === 1) {
		const out: OtOp = [];
		transformComponentInto(out, op[0], other[0], side);
		return out;
	}
	return side === 'left' ? transformOtPair(op, other)[0] : transformOtPair(other, op)[1];
}
