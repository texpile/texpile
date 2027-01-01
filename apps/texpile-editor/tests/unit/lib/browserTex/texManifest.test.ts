import { it, expect } from 'vitest';
import { packagesLoaded, type TexManifest } from '$lib/browserTex/texManifest';

it('fetches what a paper loads and what those load, but not a commented-out package', () => {
	const manifest: TexManifest = {
		files: {},
		bundles: {
			pdftex: { deps: ['cm'], bytes: 1 },
			cm: { deps: [], bytes: 1 },
			tikzcd: { deps: ['pgf'], bytes: 1 },
			pgf: { deps: [], bytes: 1 },
			natbib: { deps: [], bytes: 1 }
		},
		biber: { program: 0, files: 0 },
		owner: { 'tikz-cd': 'tikzcd', natbib: 'natbib', 'article.cls': 'latex' }
	};
	const source = '\\documentclass{article}\n\\usepackage{tikz-cd}\n% \\usepackage{natbib}\n';
	expect(packagesLoaded([source], manifest, 'pdftex').sort()).toEqual(['cm', 'latex', 'pdftex', 'pgf', 'tikzcd']);
});
