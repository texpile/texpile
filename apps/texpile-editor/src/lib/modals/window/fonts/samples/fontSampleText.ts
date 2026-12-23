export const SAMPLE_INLINE = 'u(x,t)';
export const SAMPLE_DISPLAY = '\\frac{\\partial u}{\\partial t} = \\alpha \\frac{\\partial^2 u}{\\partial x^2}';

export const SAMPLE_SOURCE = `\\documentclass{article}
\\begin{document}
\\section{Heat flow in a thin rod}
We measure how a pulse of heat spreads along a copper rod. The temperature $u(x,t)$ follows the \\textbf{heat equation}:
\\begin{equation}
  \\frac{\\partial u}{\\partial t} = \\alpha \\frac{\\partial^2 u}{\\partial x^2}
\\end{equation}
% -> => != <= >= 0O 1lI
The diffusivity $\\alpha$ is a property of the metal. For copper it is \\emph{about ten times} larger than for steel, so the pulse is gone in seconds.

\\section{Method}
Eight sensors sit 2 cm apart. Each one is read every 50 ms, and the readings are fitted to the solution above.
\\end{document}`;

const ESC = '\x1b[';
const PROMPT = `${ESC}32m~/papers/heat-flow${ESC}0m $ `;

export const SAMPLE_TERMINAL = [
	`${PROMPT}ls`,
	`${ESC}34mfigures${ESC}0m  main.pdf  main.tex  refs.bib`,
	`${PROMPT}latexmk -pdf main.tex`,
	'Latexmk: applying rule pdflatex...',
	'Output written on main.pdf (12 pages, 284113 bytes).',
	`${ESC}1mLatexmk: All targets (main.pdf) are up-to-date${ESC}0m`,
	`${PROMPT}git status --short`,
	` ${ESC}31mM${ESC}0m main.tex`,
	`${ESC}31m??${ESC}0m figures/rod.pdf`,
	'╭──────────────────────────────╮',
	'│ 0O 1lI  () [] {}  -> => !=   │',
	'╰──────────────────────────────╯',
	PROMPT
].join('\r\n');
