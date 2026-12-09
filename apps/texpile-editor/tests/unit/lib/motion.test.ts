import { describe, expect, it } from 'vitest';
import { cssTimeMs } from '$lib/motion';

describe('cssTimeMs', () => {
	it('reads the minified seconds the packaged build ships', () => {
		expect(cssTimeMs('.2s')).toBe(200);
		expect(cssTimeMs(' 200ms')).toBe(200);
		expect(cssTimeMs('0s')).toBe(0);
	});
});
