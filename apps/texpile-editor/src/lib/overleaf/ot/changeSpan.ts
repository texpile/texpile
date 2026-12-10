import { isComment, type OtOp } from './otOp';
import type { OverleafRanges } from './overleafRanges';

export type TextSpan = { from: number; to: number };

/** the stretch of the text the tracked changes `ids` cover; none found covers nothing */
export function changesSpan(ranges: OverleafRanges, ids: readonly string[]): TextSpan {
	const changes = ranges.changes.filter((change) => ids.includes(change.id));
	const from = Math.min(...changes.map((change) => change.op.p));
	const to = Math.max(...changes.map((change) => change.op.p + ('i' in change.op ? change.op.i.length : 0)));
	return { from, to };
}

export function insideSpan(op: OtOp, from: number, to: number): boolean {
	return op.every(
		(component) => isComment(component) || (component.p >= from && component.p + ('d' in component ? component.d.length : 0) <= to)
	);
}
