import { describe, expect, it } from 'vitest';
import { keepBothMerge } from '$lib/mirror/keepBothMerge';

function apply(text: string, edits: { from: number; to: number; insert: string }[]): string {
	return [...edits].reverse().reduce((t, e) => t.slice(0, e.from) + e.insert + t.slice(e.to), text);
}

describe('keepBothMerge', () => {
	it('keeps an append from outside and a word typed at the same end', () => {
		const common = '@book{a}\n';
		const memory = common + ' typed';
		const disk = common + '\n@misc{b}\n';
		expect(apply(memory, keepBothMerge(disk, common, memory)!)).toBe(common + ' typed\n@misc{b}\n');
	});

	it('gives up when both replaced the same words', () => {
		expect(keepBothMerge('one X three', 'one two three', 'one Y three')).toBeNull();
	});
});
