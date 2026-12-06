import { expect, it } from 'vitest';
import { isMirrored, texOfPdf } from '$lib/mirror/mirrorFilter';

it('keeps the folder state, dotfiles and build output off the remote unless the remote has them already', () => {
	for (const rel of ['.texpile/mirror/state.json', '.git/config', 'figures/.DS_Store', '_draft/draft.pdf', 'node_modules/x.js'])
		expect(isMirrored(rel, false), rel).toBe(false);
	for (const rel of ['main.aux', 'main.log', 'main.fls', 'main.fdb_latexmk', 'main.synctex.gz', 'main.out', 'main.toc', 'main.bbl'])
		expect(isMirrored(rel, false), rel).toBe(false);
	expect(isMirrored('main.pdf', false, (rel) => rel === 'main.pdf')).toBe(false);
	expect(isMirrored('main.bbl', true)).toBe(true);
	expect(isMirrored('figures/plot.pdf', false, (rel) => rel === 'main.pdf')).toBe(true);
	expect(isMirrored('chapters/intro.tex', false)).toBe(true);
});

it('names the .tex a PDF would be compiled from', () => {
	expect(texOfPdf('chapters/intro.PDF')).toBe('chapters/intro.tex');
	expect(texOfPdf('main.tex')).toBeNull();
});
