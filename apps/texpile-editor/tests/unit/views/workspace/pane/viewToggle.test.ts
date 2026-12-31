import { expect, it } from 'vitest';
import { hasViewToggle } from '../../../../../src/views/workspace/pane/viewToggle';

it('offers a guest the figure editor for a .tikz file, and the reference editor to the host only', () => {
	expect(hasViewToggle('session/fig.tikz', 'text', true)).toBe(true);
	expect(hasViewToggle('session/refs.bib', 'bib', true)).toBe(false);
	expect(hasViewToggle('/p/refs.bib', 'bib', false)).toBe(true);
});
