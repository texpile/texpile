import { expect, it } from 'vitest';
import { isMirrored, signsOfBuiltPdf } from '$lib/mirror/mirrorFilter';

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

it('knows a compiled PDF by the source or the sidecars it was made with', () => {
	expect(signsOfBuiltPdf('main.PDF')).toContain('main.tex');
	expect(signsOfBuiltPdf('output/main.pdf')).toEqual(expect.arrayContaining(['main.tex', 'output/main.log']));
	expect(signsOfBuiltPdf('main.tex')).toEqual([]);
});
