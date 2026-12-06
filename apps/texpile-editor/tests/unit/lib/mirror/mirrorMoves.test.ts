import { describe, expect, it } from 'vitest';
import { pairMoves } from '$lib/mirror/mirrorMoves';

describe('pairMoves', () => {
	it('pairs equal content once each and prefers the same file name', () => {
		const moved = pairMoves(
			[
				{ id: 'a', path: 'x/a.txt', key: 'same' },
				{ id: 'b', path: 'x/b.txt', key: 'same' }
			],
			[
				{ path: 'y/b.txt', keys: ['same'] },
				{ path: 'y/a.txt', keys: ['same'] },
				{ path: 'y/other.txt', keys: ['other'] }
			]
		);
		expect(Object.fromEntries(moved)).toEqual({ 'y/a.txt': 'a', 'y/b.txt': 'b' });
	});
});
