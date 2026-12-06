import { expect, it } from 'vitest';
import { freeFolderName, mirrorFolderName } from '../../../../../electron/src/mirror/mirrorFolderName';

it('names a mirror folder after the project in a form every OS accepts, numbered when taken', () => {
	expect(mirrorFolderName('Thesis: draft 2/3?')).toBe('Thesis draft 2 3');
	expect(mirrorFolderName('notes. ')).toBe('notes');
	expect(mirrorFolderName('CON')).toBe('CON_');
	expect(mirrorFolderName('..')).toBe('Project');
	expect(mirrorFolderName('.hidden')).toBe('hidden');
	const taken = new Set(['paper', 'paper (2)']);
	expect(freeFolderName('paper', (name) => taken.has(name))).toBe('paper (3)');
	expect(freeFolderName('essay', (name) => taken.has(name))).toBe('essay');
});
