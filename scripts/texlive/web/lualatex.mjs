// What LuaLaTeX reads besides the packages, written into the tree's texmf-var by the browser's own engine: its format
// (one from another build hangs, since it holds Lua bytecode), luaotfload's font names, and the caches of the fonts
// the papers in warmPapers use, which the first pass of every paper would otherwise write.
//   node scripts/texlive/web/lualatex.mjs <texlive-dir> <engine-dir>
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HEAP_START, TEX_ENGINES, TEX_ENV, TEXLIVE_FILE_TIME } from '../../../apps/texpile-editor/src/lib/browserTex/texEngines.ts';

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
const { default: start } = await import(pathToFileURL(resolve(engineDir, 'luahbtex.mjs')).href);
const said = [];
const engine = await start({
	thisProgram: '/bin/busytex',
	noInitialRun: true,
	preRun: [(m) => Object.assign(m.ENV, TEX_ENV)],
	print: (line) => said.push(line),
	printErr: (line) => said.push(line)
});
const { FS } = engine;
const heapStart = engine.HEAPU8.slice(0, HEAP_START);

function run(...args) {
	engine.callMain([...command, '--interaction=nonstopmode', ...args]);
	engine._flush_streams();
	engine.HEAPU8.fill(0);
	engine.HEAPU8.set(heapStart);
}

function copyIn(rel) {
	FS.mkdirTree(`/texlive/${rel}`);
	for (const entry of readdirSync(join(tree, rel), { withFileTypes: true })) {
		const path = `${rel}/${entry.name}`;
		if (entry.isDirectory()) copyIn(path);
		else if (entry.isFile()) {
			FS.writeFile(`/texlive/${path}`, readFileSync(join(tree, path)));
			FS.utime(`/texlive/${path}`, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
		}
	}
}

function copyOut(rel) {
	for (const name of FS.readdir(`/texlive/${rel}`).filter((n) => !n.startsWith('.'))) {
		const path = `${rel}/${name}`;
		if (FS.isDir(FS.stat(`/texlive/${path}`).mode)) copyOut(path);
		else if (!UNPACKED.test(path)) {
			mkdirSync(join(tree, rel), { recursive: true });
			writeFileSync(join(tree, path), FS.readFile(`/texlive/${path}`));
			console.log(path, FS.stat(`/texlive/${path}`).size);
		}
	}
}

FS.mkdir('/bin');
FS.writeFile('/bin/busytex', '');
for (const rel of ['texmf-dist/tex', 'texmf-dist/fonts', 'texmf-dist/web2c', 'texmf-var/tex', 'texmf-var/fonts']) copyIn(rel);
FS.writeFile('/texlive/texmf-dist/ls-R', readFileSync(join(tree, 'texmf-dist/ls-R')));

FS.mkdir('/work');
FS.chdir('/work');
run('--ini', '--jobname=lualatex', 'lualatex.ini');
if (!FS.analyzePath('/work/lualatex.fmt').exists) throw new Error(`no format:\n${said.slice(-40).join('\n')}`);
FS.mkdirTree(dirname(format));
FS.writeFile(format, FS.readFile('/work/lualatex.fmt'));
for (const paper of warmPapers) {
	FS.writeFile('/work/warm.tex', paper);
	said.length = 0;
	run('--fmt', format, 'warm.tex');
	if (!FS.analyzePath('/work/warm.pdf').exists) throw new Error(`no PDF:\n${said.slice(-40).join('\n')}`);
	FS.unlink('/work/warm.pdf');
}
copyOut('texmf-var/web2c/luahbtex');
copyOut('texmf-var/luatex-cache');
