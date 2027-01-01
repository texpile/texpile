// The names of the tree's OpenType and TrueType fonts as fontconfig keeps them, written into the tree's texmf-var by the
// browser's own XeTeX: \setmainfont{TeX Gyre Termes} finds its file there, and no font is read to learn its name.
//   node scripts/texlive/web/xelatex.mjs <texlive-dir> <engine-dir>
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FONT_NAMES, FONTS_CONF, TEX_ENGINES, TEX_ENV } from '../../../apps/texpile-editor/src/lib/browserTex/engine/texEngines.ts';
import { startTreeEngine } from './treeEngine.mjs';

const [tree, engineDir] = process.argv.slice(2);
if (!engineDir) throw new Error('usage: xelatex.mjs <texlive-dir> <engine-dir>');

const { command, format } = TEX_ENGINES.xelatex;
const { FS, said, run, copyOut } = await startTreeEngine(tree, engineDir, 'xetex');
FS.mkdirTree(dirname(format));
FS.writeFile(format, readFileSync(join(tree, format.replace('/texlive/', ''))));
FS.mkdirTree(FONT_NAMES);
FS.writeFile(TEX_ENV.FONTCONFIG_FILE, FONTS_CONF);
FS.writeFile(
	'/work/names.tex',
	'\\documentclass{article}\\usepackage{fontspec}\\setmainfont{TeX Gyre Termes}\\begin{document}a\\end{document}'
);
run(...command, '--interaction=nonstopmode', '--fmt', format, 'names.tex');
if (!FS.analyzePath('/work/names.xdv').exists) throw new Error(`no page:\n${said.slice(-40).join('\n')}`);
copyOut(FONT_NAMES.replace('/texlive/', ''));
