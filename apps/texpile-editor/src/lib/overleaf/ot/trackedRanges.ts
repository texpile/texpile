import { isDelete, isInsert, type OtComponent, type OtDelete, type OtInsert, type OtOp } from './otOp';
import { shiftRanges, type OverleafRanges, type OverleafTrackedChange } from './overleafRanges';

/** one tracked update's `tc`; the server names the changes it makes the seed, then a count from 1 */
export class TrackSeed {
	private made = 0;
	constructor(readonly seed: string) {}

	nextId(): string {
		return this.seed + (++this.made).toString(16).padStart(6, '0');
	}
}

type Tracking = { userId: string; nextId: () => string; ts: string };

function isOwnInsert(change: OverleafTrackedChange, userId: string): change is OverleafTrackedChange & { op: OtInsert } {
	return 'i' in change.op && (change.metadata?.user_id ?? '') === userId;
}

function trackInsert(ranges: OverleafRanges, by: OtInsert, t: Tracking): OverleafRanges {
	const shifted = shiftRanges(ranges, [by]);
	const inside = ranges.changes.some((c) => 'i' in c.op && c.op.p < by.p && by.p < c.op.p + c.op.i.length);
	if (inside) return shifted;
	const end = by.p + by.i.length;
	const own = shifted.changes.find((c) => isOwnInsert(c, t.userId) && (c.op.p + c.op.i.length === by.p || c.op.p === end));
	if (own) {
		const op = own.op as OtInsert;
		const grown = op.p === end ? { p: by.p, i: by.i + op.i } : { p: op.p, i: op.i + by.i };
		return { ...shifted, changes: shifted.changes.map((c) => (c === own ? { ...c, op: grown } : c)) };
	}
	const added = { id: t.nextId(), op: { p: by.p, i: by.i }, metadata: { user_id: t.userId, ts: t.ts } };
	return { ...shifted, changes: [...shifted.changes, added] };
}

// text removed from inside an insert just goes; the rest, with the author's deletes it touches, is one delete
function trackDelete(ranges: OverleafRanges, by: OtDelete, t: Tracking): OverleafRanges {
	const end = by.p + by.d.length;
	const inserts = ranges.changes.flatMap((c) => ('i' in c.op ? [[c.op.p, c.op.p + c.op.i.length]] : [])).sort((a, b) => a[0] - b[0]);
	const points = ranges.changes
		.filter((c) => 'd' in c.op && (c.metadata?.user_id ?? '') === t.userId && c.op.p >= by.p && c.op.p <= end)
		.sort((a, b) => a.op.p - b.op.p);
	let removed = '';
	let at = by.p;
	function takeUpTo(to: number): void {
		for (let i = at; i < to;) {
			const cover = inserts.find(([from, until]) => from <= i && i < until);
			const next = cover ? Math.min(cover[1], to) : Math.min(to, inserts.find(([from]) => from > i)?.[0] ?? to);
			if (!cover) removed += by.d.slice(i - by.p, next - by.p);
			i = next;
		}
		at = to;
	}
	for (const point of points) {
		takeUpTo(point.op.p);
		removed += (point.op as OtDelete).d;
	}
	takeUpTo(end);
	const shifted = shiftRanges({ ...ranges, changes: ranges.changes.filter((c) => !points.includes(c)) }, [by]);
	if (!removed) return shifted;
	const kept = points[0];
	const change = { id: kept?.id ?? t.nextId(), op: { p: by.p, d: removed }, metadata: kept?.metadata ?? { user_id: t.userId, ts: t.ts } };
	return { ...shifted, changes: [...shifted.changes, change] };
}

/** the ranges after a tracked update by `userId`, as the server will record it */
export function trackRanges(ranges: OverleafRanges, op: readonly OtComponent[], userId: string, ids: TrackSeed): OverleafRanges {
	const t = { userId, nextId: () => ids.nextId(), ts: new Date().toISOString() };
	return op.reduce((all, component) => {
		if (isInsert(component)) return trackInsert(all, component, t);
		if (isDelete(component)) return trackDelete(all, component, t);
		return shiftRanges(all, [component]);
	}, ranges);
}

function touchesOwn(ranges: OverleafRanges, p: number, userId: string): boolean {
	return ranges.changes.some(
		(c) => (c.metadata?.user_id ?? '') === userId && (c.op.p === p || ('i' in c.op && c.op.p + c.op.i.length === p))
	);
}

/** a typed insert moved beside the author's own tracked change where that gives the same text, so the server joins them */
export function besideOwnChange(op: OtOp, text: string, ranges: OverleafRanges, userId: string): OtOp {
	const [only] = op;
	if (op.length !== 1 || !isInsert(only) || !only.i || touchesOwn(ranges, only.p, userId)) return op;
	if (ranges.changes.some((c) => 'i' in c.op && c.op.p < only.p && only.p < c.op.p + c.op.i.length)) return op;
	const places: OtInsert[] = [];
	for (let p = only.p, i = only.i; p > 0 && text[p - 1] === i[i.length - 1];) {
		i = text[p - 1] + i.slice(0, -1);
		places.push({ p: --p, i });
	}
	for (let p = only.p, i = only.i; p < text.length && text[p] === i[0];) {
		i = i.slice(1) + text[p];
		places.push({ p: ++p, i });
	}
	places.sort((a, b) => Math.abs(a.p - only.p) - Math.abs(b.p - only.p));
	const beside = places.find((place) => touchesOwn(ranges, place.p, userId));
	return beside ? [beside] : op;
}
