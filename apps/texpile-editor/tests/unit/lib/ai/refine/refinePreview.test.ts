import { it, expect } from 'vitest';
import { previewKeyAction } from '$lib/ai/refine/refinePreview.svelte';

const key = (key: string, mods: Partial<KeyboardEvent> = {}) =>
	({ key, isComposing: false, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...mods }) as KeyboardEvent;

it('keeps on Enter and discards on Esc in the document only, and lets a typed key leave the suggestion', () => {
	expect(previewKeyAction(key('Enter'), true)).toBe('keep');
	expect(previewKeyAction(key('Escape'), true)).toBe('discard');
	expect(previewKeyAction(key('Enter'), false)).toBe(null);
	expect(previewKeyAction(key('Enter', { shiftKey: true }), true)).toBe('leave');
	expect(previewKeyAction(key('ArrowDown'), true)).toBe(null);
	expect(previewKeyAction(key('a'), true)).toBe('leave');
});
