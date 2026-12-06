// Overleaf's text operation: components apply in sequence, `p` counts UTF-16 units of the text so far

export type OtInsert = { p: number; i: string };
export type OtDelete = { p: number; d: string };
/** anchors comment thread `t` on the text `c`; changes nothing */
export type OtComment = { p: number; c: string; t: string };
export type OtComponent = OtInsert | OtDelete | OtComment;
export type OtOp = OtComponent[];

export class OtApplyError extends Error {}

export function isInsert(component: OtComponent): component is OtInsert {
	return typeof (component as OtInsert).i === 'string';
}

export function isDelete(component: OtComponent): component is OtDelete {
	return typeof (component as OtDelete).d === 'string';
}

export function isComment(component: OtComponent): component is OtComment {
	return typeof (component as OtComment).c === 'string';
}

export function applyOtOp(before: string, op: readonly OtComponent[]): string {
	let text = before;
	for (const component of op) {
		if (component.p < 0 || component.p > text.length) throw new OtApplyError(`position ${component.p} is outside the text`);
		if (isInsert(component)) {
			text = text.slice(0, component.p) + component.i + text.slice(component.p);
		} else if (isDelete(component)) {
			const end = component.p + component.d.length;
			if (text.slice(component.p, end) !== component.d) throw new OtApplyError('delete does not match the text');
			text = text.slice(0, component.p) + text.slice(end);
		} else if (text.slice(component.p, component.p + component.c.length) !== component.c) {
			throw new OtApplyError('comment does not match the text');
		}
	}
	return text;
}

/** adds a component to the end of an op, merging it into the last one where the server's text type does */
export function appendComponent(op: OtOp, component: OtComponent): void {
	if (isInsert(component) && component.i === '') return;
	if (isDelete(component) && component.d === '') return;
	const last = op[op.length - 1];
	if (last && isInsert(last) && isInsert(component) && last.p <= component.p && component.p <= last.p + last.i.length) {
		const at = component.p - last.p;
		op.splice(-1, 1, { p: last.p, i: last.i.slice(0, at) + component.i + last.i.slice(at) });
	} else if (last && isDelete(last) && isDelete(component) && component.p <= last.p && last.p <= component.p + component.d.length) {
		const at = last.p - component.p;
		op.splice(-1, 1, { p: component.p, d: component.d.slice(0, at) + last.d + component.d.slice(at) });
	} else {
		op.push(component);
	}
}

/** `first` then `second` as one op */
export function composeOtOps(first: readonly OtComponent[], second: readonly OtComponent[]): OtOp {
	const op = [...first];
	for (const component of second) appendComponent(op, component);
	return op;
}

/** the op that takes `op` back on the text it produced; comment anchors are left out */
export function invertOtOp(op: readonly OtComponent[]): OtOp {
	const inverse: OtOp = [];
	for (let k = op.length - 1; k >= 0; k--) {
		const component = op[k];
		if (isInsert(component)) inverse.push({ p: component.p, d: component.i });
		else if (isDelete(component)) inverse.push({ p: component.p, i: component.d });
	}
	return inverse;
}

function sameComponent(a: OtComponent, b: OtComponent): boolean {
	if (a.p !== b.p) return false;
	if (isInsert(a)) return isInsert(b) && a.i === b.i;
	if (isDelete(a)) return isDelete(b) && a.d === b.d;
	return isComment(b) && a.c === b.c && a.t === b.t;
}

export function sameOtOp(a: readonly OtComponent[], b: readonly OtComponent[]): boolean {
	return a.length === b.length && a.every((component, k) => sameComponent(component, b[k]));
}

/** true when the op changes the text; comment anchors alone do not */
export function changesText(op: readonly OtComponent[]): boolean {
	return op.some((component) => !isComment(component));
}
