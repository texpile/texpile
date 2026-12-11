import { describe, expect, it } from 'vitest';
import { besideOwnChange, trackRanges, TrackSeed } from '$lib/overleaf/ot/trackedRanges';
import type { OverleafRanges } from '$lib/overleaf/ot/overleafRanges';

const me = 'u1';
const empty: OverleafRanges = { changes: [], comments: [] };
const ops = (r: OverleafRanges) => r.changes.map((c) => ({ id: c.id, op: c.op }));

describe('trackRanges', () => {
	it('names and joins changes as the server does', () => {
		// one update of three components, then a second update typing at the end of the first insert
		const first = trackRanges(
			empty,
			[
				{ i: 'XX', p: 0 },
				{ d: 'graph', p: 76 },
				{ i: 'YY', p: 80 }
			],
			me,
			new TrackSeed('abcdefabcdefabcdef')
		);
		const second = trackRanges(first, [{ i: 'Z', p: 2 }], me, new TrackSeed('111111222222333333'));
		expect(ops(second)).toEqual([
			{ id: 'abcdefabcdefabcdef000001', op: { p: 0, i: 'XXZ' } },
			{ id: 'abcdefabcdefabcdef000002', op: { p: 77, d: 'graph' } },
			{ id: 'abcdefabcdefabcdef000003', op: { i: 'YY', p: 81 } }
		]);
	});

	it('backspace takes back own new words and gathers old ones into one delete', () => {
		let r = trackRanges(empty, [{ i: 'new', p: 10 }], me, new TrackSeed('a'.repeat(18)));
		r = trackRanges(r, [{ d: 'w', p: 12 }], me, new TrackSeed('b'.repeat(18)));
		r = trackRanges(r, [{ d: 'ne', p: 10 }], me, new TrackSeed('c'.repeat(18)));
		r = trackRanges(r, [{ d: 'd', p: 9 }], me, new TrackSeed('d'.repeat(18)));
		r = trackRanges(r, [{ d: 'l', p: 8 }], me, new TrackSeed('e'.repeat(18)));
		expect(ops(r)).toEqual([{ id: `${'d'.repeat(18)}000001`, op: { p: 8, d: 'ld' } }]);
	});
});

it('a space typed after own words goes beside them, where the editor wrote it after the next space', () => {
	// "past activations" typed over as "prior", then a space: the editor's text diff puts it after the space before "recover"
	const text = 'We observe that prior recover.';
	const r = trackRanges(
		empty,
		[
			{ d: 'ast activations', p: 17 },
			{ i: 'rior', p: 17 }
		],
		me,
		new TrackSeed('a'.repeat(18))
	);
	const op = besideOwnChange([{ p: 22, i: ' ' }], text, r, me);
	expect(op).toEqual([{ p: 21, i: ' ' }]);
	expect(ops(trackRanges(r, op, me, new TrackSeed('b'.repeat(18)))).map((c) => c.op)).toEqual([
		{ p: 22, d: 'ast activations' },
		{ p: 17, i: 'rior ' }
	]);
});
