import { expect, test } from 'vitest';
import { OtDocState } from '$lib/overleaf/ot/otDocState';

test('an untracked edit goes out on its own between tracked ones', () => {
	const ot = new OtDocState('abc', 0);
	ot.submit([{ p: 0, i: 'x' }]);
	ot.submit([{ p: 1, i: 'y' }], 'untracked');
	ot.submit([{ p: 2, i: 'z' }]);
	const sent: string[] = [];
	for (let v = 0; v < 3; v++) {
		expect(ot.nextUpdate('d', 's')).toBeTruthy();
		sent.push(ot.inflightTracking);
		ot.receive({ doc: 'd', v, op: undefined } as never);
	}
	expect(sent).toEqual(['auto', 'untracked', 'auto']);
	expect(ot.synced).toBe(true);
});
