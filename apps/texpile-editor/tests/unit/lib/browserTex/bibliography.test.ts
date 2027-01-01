import { it, expect } from 'vitest';
import { bibFilesOf } from '$lib/browserTex/bibliography';

// an arXiv source ships its .bbl without the .bib, and bibtex would empty the bibliography
it('names every .bib the .aux asks for, so a missing one leaves the shipped .bbl alone', () => {
	const aux = '\\relax\n\\citation{he16}\n\\bibstyle{ieee}\n\\bibdata{refs,more.bib}\n';
	expect(bibFilesOf(aux)).toEqual(['refs.bib', 'more.bib']);
	expect(bibFilesOf('\\relax\n')).toEqual([]);
});
