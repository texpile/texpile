import { expect, test } from 'vitest';
import { startRowsIn } from '../../../../src/views/start/startRoom';

test('the start screen lists never ask for more height than the window has', () => {
	const total = { recents: 8, projects: 9 };
	const cost = (s: { recents: number; projects: number }) => (s.recents + s.projects) * 32 + 40;
	for (let room = 104; room < 600; room++) expect(cost(startRowsIn(room, 32, 20, total))).toBeLessThanOrEqual(room);
	expect(startRowsIn(600, 32, 20, total)).toEqual({ recents: 5, projects: 5 });
	// a list shown whole has no More line to pay for
	expect(startRowsIn(96, 32, 20, { recents: 2, projects: 1 })).toEqual({ recents: 2, projects: 1 });
	expect(startRowsIn(0, 32, 20, { recents: 3, projects: 0 })).toEqual({ recents: 1, projects: 0 });
});
