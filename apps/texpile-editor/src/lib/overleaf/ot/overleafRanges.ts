import { isComment, isDelete, isInsert, type OtComponent } from './otOp';
import { shiftPosition } from './otTransform';
import { decodeOverleafString } from './overleafText';

export type OverleafRangeMeta = { user_id?: string; ts?: string };
export type OverleafTrackedChange = {
	id: string;
	op: { p: number; i: string } | { p: number; d: string };
	metadata?: OverleafRangeMeta;
};
export type OverleafCommentRange = { id: string; op: { p: number; c: string; t: string }; metadata?: OverleafRangeMeta };
/** comments and tracked changes, positioned in the local text */
export type OverleafRanges = { changes: OverleafTrackedChange[]; comments: OverleafCommentRange[] };

type RawRanges = { changes?: OverleafTrackedChange[]; comments?: OverleafCommentRange[] };

export function decodeOverleafRanges(raw: unknown): OverleafRanges {
	const ranges = (raw ?? {}) as RawRanges;
	return {
		changes: (ranges.changes ?? []).map((change) => ({
			...change,
			op:
				'i' in change.op
					? { p: change.op.p, i: decodeOverleafString(change.op.i) }
					: { p: change.op.p, d: decodeOverleafString(change.op.d) }
		})),
		comments: (ranges.comments ?? []).map((comment) => ({
			...comment,
			op: { ...comment.op, c: decodeOverleafString(comment.op.c) }
		}))
	};
}

// a span of text after one component; an insert strictly inside it grows it, a delete over it cuts it
function shiftSpan(p: number, text: string, by: OtComponent): { p: number; text: string } {
	if (isInsert(by)) {
		if (p < by.p && by.p < p + text.length) return { p, text: text.slice(0, by.p - p) + by.i + text.slice(by.p - p) };
		return { p: shiftPosition(p, by, true), text };
	}
	if (!isDelete(by) || p + text.length <= by.p) return { p, text };
	const cutEnd = by.p + by.d.length;
	if (p >= cutEnd) return { p: p - by.d.length, text };
	const kept = (p < by.p ? text.slice(0, by.p - p) : '') + (p + text.length > cutEnd ? text.slice(cutEnd - p) : '');
	return { p: shiftPosition(p, by, false), text: kept };
}

/** the ranges after `op` was applied to the text they sit in; a comment component adds or moves its thread */
export function shiftRanges(ranges: OverleafRanges, op: readonly OtComponent[]): OverleafRanges {
	if (!op.length) return ranges;
	let { changes, comments } = ranges;
	for (const component of op) {
		if (isComment(component)) {
			const anchored = { id: component.t, op: { p: component.p, c: component.c, t: component.t } };
			comments = [...comments.filter((comment) => comment.id !== component.t), anchored];
			continue;
		}
		comments = comments.map((comment) => {
			const span = shiftSpan(comment.op.p, comment.op.c, component);
			return { ...comment, op: { p: span.p, c: span.text, t: comment.op.t } };
		});
		changes = changes.map((change) => {
			if ('d' in change.op) return { ...change, op: { p: shiftPosition(change.op.p, component, true), d: change.op.d } };
			const span = shiftSpan(change.op.p, change.op.i, component);
			return { ...change, op: { p: span.p, i: span.text } };
		});
	}
	return { changes: changes.filter((change) => !('i' in change.op) || change.op.i !== ''), comments };
}
