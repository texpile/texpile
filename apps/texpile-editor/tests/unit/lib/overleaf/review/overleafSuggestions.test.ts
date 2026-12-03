import { describe, expect, it } from 'vitest';
import { suggestionsOf } from '$lib/overleaf/review/overleafSuggestions';
import { decisionOf } from '$lib/overleaf/review/reconcileSuggestions';
import { buildAnchor } from '$lib/comments/anchor';
import type { CommentThread } from '$lib/comments/log';

const meta = (user_id: string) => ({ user_id, ts: '2026-12-01T00:00:00.000Z' });

describe('suggestionsOf', () => {
	it('reads a delete beside an insert of one author as a replace, on either side', () => {
		const text = 'a Just b Our c';
		const found = suggestionsOf(
			{
				changes: [
					{ id: 'd1', op: { p: 2, d: 'Simply' }, metadata: meta('u') },
					{ id: 'i1', op: { p: 2, i: 'Just' }, metadata: meta('u') },
					{ id: 'i2', op: { p: 9, i: 'Our' }, metadata: meta('u') },
					{ id: 'd2', op: { p: 12, d: 'Your' }, metadata: meta('u') }
				],
				comments: []
			},
			text
		);
		expect(found.map((s) => [s.quote, s.restore, s.changeIds])).toEqual([
			['Just', 'Simply', ['d1', 'i1']],
			['Our', 'Your', ['d2', 'i2']]
		]);
	});

	it('keeps the changes of two authors apart', () => {
		const found = suggestionsOf(
			{
				changes: [
					{ id: 'd1', op: { p: 2, d: 'old' }, metadata: meta('a') },
					{ id: 'i1', op: { p: 2, i: 'new' }, metadata: meta('b') }
				],
				comments: []
			},
			'a new b'
		);
		expect(found).toHaveLength(2);
	});
});

describe('decisionOf', () => {
	const text = 'before old after';
	const thread = (quote: string, restore: string): CommentThread =>
		({
			id: 't',
			file: 'main.tex',
			anchor: buildAnchor(quote ? 'before new after' : 'before  after', 7, 7 + quote.length),
			resolved: false,
			messages: [],
			restore
		}) as CommentThread;

	it('reads the old words back as a reject and a vanished change as an accept', () => {
		expect(decisionOf(thread('', 'old'), text, true)).toBe('rejected');
		expect(decisionOf(thread('', 'old'), 'before  after', true)).toBe('accepted');
	});
});
