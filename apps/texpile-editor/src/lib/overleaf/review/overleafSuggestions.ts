import type { OverleafRanges } from '../ot/overleafRanges';

/** one or two tracked changes of one author that read as a single suggestion */
export type SuggestedChange = {
	/** the id of its first change */
	key: string;
	changeIds: string[];
	userId: string;
	at: string;
	from: number;
	to: number;
	/** the new words, which are in the text */
	quote: string;
	/** the old words, which are only in the change */
	restore: string;
};

/** tracked changes as suggestions: an insert is new words, a delete is old words, and a delete beside an insert
 *  of the same author is a replace */
export function suggestionsOf(ranges: OverleafRanges, text: string): SuggestedChange[] {
	const inserts = ranges.changes.flatMap((change) => ('i' in change.op ? [{ change, op: change.op }] : []));
	const deletes = ranges.changes.flatMap((change) => ('d' in change.op ? [{ change, op: change.op }] : []));
	const paired = new Set<string>();
	const out: SuggestedChange[] = [];
	for (const del of deletes) {
		const user = del.change.metadata?.user_id ?? '';
		const beside = inserts.find(
			(ins) =>
				!paired.has(ins.change.id) &&
				(ins.change.metadata?.user_id ?? '') === user &&
				(ins.op.p === del.op.p || ins.op.p + ins.op.i.length === del.op.p)
		);
		if (beside) paired.add(beside.change.id);
		const from = beside ? beside.op.p : del.op.p;
		const to = beside ? beside.op.p + beside.op.i.length : del.op.p;
		out.push({
			key: del.change.id,
			changeIds: beside ? [del.change.id, beside.change.id] : [del.change.id],
			userId: user,
			at: del.change.metadata?.ts ?? '',
			from,
			to,
			quote: text.slice(from, to),
			restore: del.op.d
		});
	}
	for (const ins of inserts) {
		if (paired.has(ins.change.id)) continue;
		out.push({
			key: ins.change.id,
			changeIds: [ins.change.id],
			userId: ins.change.metadata?.user_id ?? '',
			at: ins.change.metadata?.ts ?? '',
			from: ins.op.p,
			to: ins.op.p + ins.op.i.length,
			quote: text.slice(ins.op.p, ins.op.p + ins.op.i.length),
			restore: ''
		});
	}
	return out.sort((a, b) => a.from - b.from || a.to - b.to);
}
