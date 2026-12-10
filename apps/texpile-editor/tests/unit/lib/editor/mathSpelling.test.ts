import { describe, it, expect } from 'vitest';
import { keepSourceSpelling } from '$lib/editor/visual/extensions/mathlivebridge/mathSpelling';

describe('keepSourceSpelling', () => {
	it('keeps the source spacing around an edit MathLive wrote back in its own spelling', () => {
		const stored = '\\begin{align}\nx &= y + 1 \\\\\nz &= 2x\n\\end{align}';
		expect(keepSourceSpelling(stored, '\\begin{align}x & =y+1\\\\ z & =2x+3\\end{align}')).toBe(
			'\\begin{align}\nx &= y + 1 \\\\\nz &= 2x+3\n\\end{align}'
		);
	});

	it('keeps a space typed inside text, which TeX prints', () => {
		expect(keepSourceSpelling('0 & \\text{otherwise}', '0 & \\text{other wise}')).toBe('0 & \\text{other wise}');
	});

	it('drops the space a new formula held once something is typed in it', () => {
		expect(keepSourceSpelling(' ', 'k')).toBe('k');
		expect(keepSourceSpelling('k ', 'k^2')).toBe('k^2');
	});
});
