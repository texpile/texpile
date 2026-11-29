import { it, expect } from 'vitest';
import { writtenText } from '$lib/ai/refine/writePrompt';

it('sets new text on a blank line off as its own paragraph, and spaces words written inside a line', () => {
	const doc = 'First paragraph.\n\nSecond paragraph.';
	const blank = doc.indexOf('\nSecond');
	const between = doc.slice(0, blank) + writtenText('A new paragraph.', doc.slice(0, blank), doc.slice(blank)) + doc.slice(blank);
	expect(between).toBe('First paragraph.\n\nA new paragraph.\n\nSecond paragraph.');

	const mid = doc.indexOf(' paragraph.');
	const inline = doc.slice(0, mid) + writtenText('```latex\nshort\n```', doc.slice(0, mid), doc.slice(mid)) + doc.slice(mid);
	expect(inline).toBe('First short paragraph.\n\nSecond paragraph.');
});
