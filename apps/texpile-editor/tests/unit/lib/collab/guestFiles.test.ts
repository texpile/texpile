import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { guestFilesOf } from '$lib/collab/guestFiles';
import { manifestOf } from '$lib/collab/session';

describe('guestFilesOf', () => {
	it('lists only paths inside the folder', () => {
		const doc = new Y.Doc();
		for (const rel of ['main.tex', 'figs/a b.tex', '../x.tex', 'a\\..\\..\\x.tex', '/x.tex', 'C:/x.tex'])
			manifestOf(doc).set(rel, { kind: 'text', size: 1 });
		expect(guestFilesOf(doc).map((f) => f.rel)).toEqual(['main.tex', 'figs/a b.tex']);
	});
});
