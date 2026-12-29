import { it, expect } from 'vitest';
import { engineFor } from '$lib/browserTex/engineFor';

const paper = (preamble: string) => `\\documentclass{article}\n${preamble}\n\\begin{document}x\\end{document}`;

it.each([
	['pdflatex', { 'main.tex': paper('\\usepackage[utf8]{inputenc}\\usepackage{amsmath}') }],
	['lualatex', { 'main.tex': paper('\\usepackage{unicode-math}') }],
	['lualatex', { 'main.tex': paper('\\input{setup/fonts}'), 'setup/fonts.tex': '\\usepackage{fontspec}' }],
	['lualatex', { 'main.tex': '\\documentclass{cv}\\begin{document}x\\end{document}', 'cv.cls': '\\RequirePackage{fontspec}' }],
	['lualatex', { 'main.tex': paper('\\directlua{x = 1}') }],
	['pdflatex', { 'main.tex': paper('\\usepackage{iftex}\\ifPDFTeX\\usepackage[T1]{fontenc}\\else\\usepackage{fontspec}\\fi') }],
	['pdflatex', { 'main.tex': paper('% \\usepackage{fontspec}') }],
	['lualatex', { 'main.tex': '% !TeX program = xelatex\n' + paper('') }]
])('picks %s', async (engine, files) => {
	expect(await engineFor('main.tex', files as Record<string, string>)).toBe(engine);
});
