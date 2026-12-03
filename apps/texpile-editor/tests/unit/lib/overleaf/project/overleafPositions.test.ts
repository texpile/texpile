import { describe, expect, it } from 'vitest';
import { offsetOfRowColumn, rowColumnOfOffset } from '$lib/overleaf/project/overleafPositions';

describe('overleaf positions', () => {
	const text = 'ab\n\u{1F600}x\n\nend';

	it('round-trips every offset, surrogate pairs included', () => {
		for (let offset = 0; offset <= text.length; offset++) {
			const { row, column } = rowColumnOfOffset(text, offset);
			expect(offsetOfRowColumn(text, row, column)).toBe(offset);
		}
	});

	it('keeps a column on its line and a row past the end at the end', () => {
		expect(offsetOfRowColumn(text, 0, 99)).toBe(2);
		expect(offsetOfRowColumn(text, 9, 0)).toBe(text.length);
		expect(rowColumnOfOffset(text, 6)).toEqual({ row: 1, column: 3 });
	});
});
