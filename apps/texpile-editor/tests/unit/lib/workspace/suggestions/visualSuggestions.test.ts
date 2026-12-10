import { describe, expect, it } from 'vitest';
import { recordedVisually } from '$lib/workspace/suggestions/visualSuggestions';

describe('recordedVisually', () => {
	it('grows an edited formula suggestion to a second edit at its other end', () => {
		// x = W f was suggested as x = W+1 f; the writer then types 2 at the formula's start
		const before = { text: '$x = W+1 f$', placed: [{ id: 'f', from: 6, to: 8, restore: '', author: 'Ada' }] };
		const text = '$2x = W+1 f$';
		const visual = { after: text, entries: [{ id: 'f', from: 1, to: 9, restore: 'x = W' }], ids: new Set(['f']) };
		const r = recordedVisually(before, text, visual, 'Ada', new Set());
		expect(r?.placed).toEqual([{ id: 'f', from: 1, to: 9, restore: 'x = W', author: 'Ada' }]);
	});
});
