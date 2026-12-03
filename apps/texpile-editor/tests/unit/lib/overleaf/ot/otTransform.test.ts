import { expect, it } from 'vitest';
import { applyOtOp, type OtOp } from '$lib/overleaf/ot/otOp';
import { transformOtOp, transformOtPair } from '$lib/overleaf/ot/otTransform';

it('puts the later of two inserts at one place first, as the server does', () => {
	const early: OtOp = [{ p: 0, i: 'AAA' }];
	const late: OtOp = [{ p: 0, i: 'BBB' }];
	expect(applyOtOp(applyOtOp('x', early), transformOtOp(late, early, 'left'))).toBe('BBBAAAx');
	expect(applyOtOp(applyOtOp('x', late), transformOtOp(early, late, 'right'))).toBe('BBBAAAx');
});

it('deletes what is left of overlapping deletes once, and moves and cuts a comment with the edits', () => {
	expect(transformOtOp([{ p: 1, d: 'bcd' }], [{ p: 2, d: 'cde' }], 'left')).toEqual([{ p: 1, d: 'b' }]);
	expect(transformOtOp([{ p: 2, c: 'cde', t: 'th' }], [{ p: 3, i: 'XY' }], 'left')).toEqual([{ p: 2, c: 'cXYde', t: 'th' }]);
	expect(transformOtOp([{ p: 2, c: 'cde', t: 'th' }], [{ p: 1, d: 'bc' }], 'left')).toEqual([{ p: 1, c: 'de', t: 'th' }]);
});

it('converges for random concurrent ops with several components', () => {
	let seed = 7;
	const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
	const int = (n: number) => Math.floor(random() * n);
	const randomOp = (text: string): OtOp => {
		const op: OtOp = [];
		for (let n = 1 + int(3); n > 0; n--) {
			if (random() < 0.5 || !text.length) {
				const p = int(text.length + 1);
				const i = 'xé中'.slice(int(3));
				op.push({ p, i });
				text = text.slice(0, p) + i + text.slice(p);
			} else {
				const p = int(text.length);
				const d = text.slice(p, p + 1 + int(4));
				op.push({ p, d });
				text = text.slice(0, p) + text.slice(p + d.length);
			}
		}
		return op;
	};
	for (let run = 0; run < 3000; run++) {
		const base = 'abcdefghij'.slice(int(10));
		const a = randomOp(base);
		const b = randomOp(base);
		const [a2, b2] = transformOtPair(a, b);
		expect(applyOtOp(applyOtOp(base, b), a2)).toBe(applyOtOp(applyOtOp(base, a), b2));
	}
});
