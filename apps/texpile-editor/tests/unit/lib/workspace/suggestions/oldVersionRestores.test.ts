import { describe, expect, it } from 'vitest';
import { oldVersion, restoresFrom } from '$lib/workspace/suggestions/oldVersionRestores';

function placed(id: string, from: number, to: number, restore: string) {
	return { id, from, to, restore, author: '' };
}

describe('restoresFrom', () => {
	it('reads a restore the editor wrote with other bytes off the old version', () => {
		const old = '= Notes\n\nTypst text about it.\n';
		const text = 'X\n\nTypst text about that.\n';
		// the editor wrote the removed heading with a line break the file never had
		const editor = [placed('a', 0, 1, '\n= Notes'), placed('b', 20, 24, 'it')];
		expect(oldVersion(text, editor)).not.toBe(old);
		const fixed = restoresFrom(old, text, editor)!;
		expect(fixed.map((s) => s.restore)).toEqual(['= Notes', 'it']);
		expect(oldVersion(text, fixed)).toBe(old);
	});

	it('gives up when the words between suggestions are not in the old version', () => {
		expect(restoresFrom('one two three', 'one six three', [placed('a', 0, 3, 'one')])).toBeNull();
	});
});
