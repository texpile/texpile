// What LuaLaTeX reads besides the packages, written into the tree's texmf-var by the browser's own engine: its format
// (one from another build hangs, since it holds Lua bytecode), luaotfload's font names, and the caches of the fonts
// the papers in warmPapers use, which the first pass of every paper would otherwise write.
//   node scripts/texlive/web/lualatex.mjs <texlive-dir> <engine-dir>
import { dirname } from 'node:path';
import { TEX_ENGINES } from '../../../apps/texpile-editor/src/lib/browserTex/engine/texEngines.ts';
import { startTreeEngine } from './treeEngine.mjs';

const [tree, engineDir] = process.argv.slice(2);
if (!engineDir) throw new Error('usage: lualatex.mjs <texlive-dir> <engine-dir>');

// a font cache is stored twice, and as bytecode it downloads three times as large; the font names load as either
const UNPACKED = /\/otl\/.*\.luc$|\/names\/.*\.lua(\.gz)?$/;

const preamble = '\\documentclass{article}';
const text =
	'{\\bfseries b \\itshape b} {\\itshape i} {\\slshape s} {\\scshape c} \\textsf{s \\textbf{b}} \\texttt{t \\textbf{b}} $x^{y^z}$';
const warmPapers = [
	preamble +
		'\\usepackage{fontspec}\\begin{document}' +
		text +
		'{\\tiny ' +
		text +
		'}{\\scriptsize ' +
		text +
		'}{\\footnotesize ' +
		text +
		'}{\\Large ' +
		text +
		'}{\\Huge ' +
		text +
		'}\\end{document}',
	preamble + '\\usepackage{unicode-math}\\begin{document}' + text + '\\[\\int_0^1 \\symbf{x} = \\sum\\frac12\\]\\end{document}'
];

const { command, format } = TEX_ENGINES.lualatex;
const { FS, said, run, copyOut } = await startTreeEngine(tree, engineDir, 'luahbtex');
const options = [...command, '--interaction=nonstopmode'];

run(...options, '--ini', '--jobname=lualatex', 'lualatex.ini');
if (!FS.analyzePath('/work/lualatex.fmt').exists) throw new Error(`no format:\n${said.slice(-40).join('\n')}`);
FS.mkdirTree(dirname(format));
FS.writeFile(format, FS.readFile('/work/lualatex.fmt'));
for (const paper of warmPapers) {
	FS.writeFile('/work/warm.tex', paper);
	run(...options, '--fmt', format, 'warm.tex');
	if (!FS.analyzePath('/work/warm.pdf').exists) throw new Error(`no PDF:\n${said.slice(-40).join('\n')}`);
	FS.unlink('/work/warm.pdf');
}
copyOut('texmf-var/web2c/luahbtex');
copyOut('texmf-var/luatex-cache', (path) => !UNPACKED.test(path));
