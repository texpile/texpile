// The browser's TeX Live, from an installed tree and the engine engine.sh built, as the files upload.sh puts on
// dl.texpile.com/vendor/texlive-web/<version>/:
//   manifest.json      every file the browser may read: its size and the bundle or glyph pack offset that holds it
//   core.bundle        the files most papers read (core/shared.txt)
//   packages/<n>.bundle one per TeX Live package, the rest of its runfiles; an engine's also holds its
//                      format and what most papers read with that engine alone (core/<engine>.txt)
//   glyphs.pack        Type 1, TrueType and OpenType glyph files, read by byte range
//   <engine>.mjs, <engine>.wasm for pdftex, luahbtex, xetex and metafont
//   biber.mjs, biber.wasm, biber.bundle for papers with biblatex
// Everything but glyphs.pack is stored brotli-compressed and served with Content-Encoding: br.
// formats.mjs, lualatex.mjs and xelatex.mjs have to have run on the tree first.
//   node scripts/texlive/web/pack.mjs <texlive-dir> <engine-dir> <out>
import { brotliCompressSync, constants } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const [tree, engineDir, out] = process.argv.slice(2);
if (!out) throw new Error('usage: pack.mjs <texlive-dir> <engine-dir> <out>');
const here = dirname(fileURLToPath(import.meta.url));

/** each engine and the packages it reads for nearly every paper */
const ENGINES = { pdftex: ['ec'], luahbtex: [], xetex: [] };
const GLYPH = /\.(pfb|ttf|otf)$/;
const UNREAD = /\.(ttc|afm|pfm)$/;
// the programs and the formats of the other engines
const SKIP =
	/^texmf-dist\/(scripts|doc|source)\/|^texmf-var\/(web2c\/(?!pdftex\/pdflatex\.fmt$|luahbtex\/lualatex\.fmt$|xetex\/xelatex\.fmt$)|fonts\/pk\/)/;
// what only makes a format or luaotfload's own checks, and Metafont's sources, which are in its own bundle
const BUILD_ONLY = /\/fonts\/source\/|\/(latex\.ltx|expl3-code\.tex|luaotfload-characters\.lua|fontloader-reference\.lua)$/;

const size = (path) => statSync(join(tree, path)).size;
const present = (path) => existsSync(join(tree, path)) && statSync(join(tree, path)).isFile();
const wanted = (path) => !SKIP.test(path) && !BUILD_ONLY.test(path) && !UNREAD.test(path) && present(path);

function readRunfiles() {
	const packages = new Map();
	let name = null;
	let inRunfiles = false;
	for (const line of readFileSync(join(tree, 'tlpkg/texlive.tlpdb'), 'utf8').split('\n')) {
		if (line.startsWith('name ')) {
			name = line.slice(5);
			inRunfiles = false;
		} else if (line.startsWith('runfiles')) inRunfiles = true;
		else if (!line.startsWith(' ')) inRunfiles = false;
		else if (inRunfiles && name) {
			const path = line
				.trim()
				.split(' ')[0]
				.replace(/^RELOC\//, 'texmf-dist/');
			if (!wanted(path)) continue;
			if (!packages.has(name)) packages.set(name, []);
			packages.get(name).push(path);
		}
	}
	return packages;
}

const LOAD =
	/\\(?:RequirePackage|usepackage|RequirePackageWithOptions|LoadClass|LoadClassWithOptions|PassOptionsToPackage\{[^}]*\})\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;
const INPUT =
	/\\(?:input|InputIfFileExists|IfFileExists|file_input:n|usetikzlibrary|usepgflibrary|usepgfplotslibrary|tcbuselibrary)\s*\{([^}#\\]*)\}/g;
const FONT = /(?:<[^>]*>\s*(?:s\s*\*\s*(?:\[[\d.]+\])?)?\s*|sub\*\s*)([A-Za-z][\w-]+)/g;
// these load half of TeX Live by name in code paths a paper rarely takes
const NO_EDGES = new Set(['latex', 'latex-lab', 'l3kernel', 'l3backend', 'babel']);
// fontspec-luatex.sty and its like: what they load is in their engine's bundle, and the other engines have no use for it
const ONE_ENGINE = /-(lua|xe)tex\.sty$/;

function namesLoaded(text) {
	const names = new Set();
	for (const [, list] of text.matchAll(LOAD))
		for (let n of list.split(',')) if (/^[\w.-]+$/.test((n = n.trim()))) names.add(n.includes('.') ? n : n + '.sty');
	for (const [, list] of text.matchAll(INPUT)) for (let n of list.split(',')) if (/^[\w.-]+$/.test((n = n.trim()))) names.add(n);
	return names;
}

/** which package loads which, read off the .sty/.cls sources and the fonts the .fd files name */
function readDependencies(packages, ownerByName) {
	const deps = {};
	for (const [name, files] of packages) {
		const found = new Set();
		const add = (other) => other && other !== name && found.add(other);
		for (const file of files) {
			if (/\.(sty|cls)$/.test(file) && !ONE_ENGINE.test(file) && !NO_EDGES.has(name)) {
				const text = readFileSync(join(tree, file), 'latin1').replace(/(?<!\\)%.*/g, '');
				for (const n of namesLoaded(text))
					add(
						[n, n + '.sty', n + '.tex', `tikzlibrary${n}.code.tex`, `pgflibrary${n}.code.tex`, `tcb${n}.code.tex`]
							.map((c) => ownerByName.get(c))
							.find(Boolean)
					);
			}
			if (file.endsWith('.fd'))
				for (const [, font] of readFileSync(join(tree, file), 'latin1').matchAll(FONT)) add(ownerByName.get(font + '.tfm'));
		}
		deps[name] = [...found].sort();
	}
	return deps;
}

const brotli = (bytes) =>
	brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } });

/** a 4-byte little-endian header length, the JSON [[path, size], ...] header, then the files back to back */
function writeBundle(name, paths, root = tree) {
	const contents = paths.map((p) => readFileSync(join(root, p)));
	const header = Buffer.from(JSON.stringify(paths.map((p, i) => [p, contents[i].length])));
	const length = Buffer.alloc(4);
	length.writeUInt32LE(header.length);
	const raw = Buffer.concat([length, header, ...contents]);
	mkdirSync(dirname(join(out, name)), { recursive: true });
	writeFileSync(join(out, name), brotli(raw));
	return raw.length;
}

mkdirSync(out, { recursive: true });
const packages = readRunfiles();
for (const engine in ENGINES) if (!packages.has(engine)) packages.set(engine, []);
const ownerByName = new Map();
for (const [name, files] of packages) for (const file of files) if (!ownerByName.has(basename(file))) ownerByName.set(basename(file), name);

const listed = (name) =>
	readFileSync(join(here, `core/${name}.txt`), 'utf8')
		.split('\n')
		.filter((p) => p && present(p));
const filesUnder = (dir, root = tree) =>
	readdirSync(join(root, dir), { withFileTypes: true, recursive: true })
		.filter((e) => e.isFile())
		.map((e) => relative(root, join(e.parentPath, e.name)));

const core = [...new Set([...listed('shared'), ...['texmf-dist/web2c/texmf.cnf', 'texmf-dist/ls-R', 'texmf-var/ls-R'].filter(present)])];
const files = {};
for (const p of core) files[p] = [size(p), ''];
writeBundle('core.bundle', core);

const byEngine = {
	pdftex: listed('pdftex'),
	luahbtex: [...listed('luahbtex'), ...filesUnder('texmf-var/luatex-cache')],
	xetex: [...listed('xetex'), ...filesUnder('texmf-var/fontconfig')],
	metafont: [...filesUnder('texmf-dist/fonts/source'), 'texmf-var/web2c/metafont/mf.base']
};
for (const engine in byEngine) for (const p of byEngine[engine]) files[p] = [size(p), engine];

const glyphs = openSync(join(out, 'glyphs.pack'), 'w');
let offset = 0;
const bundles = {};
const deps = readDependencies(packages, ownerByName);
for (const [name, paths] of packages) {
	const bundled = byEngine[name]?.slice() ?? [];
	for (const p of paths) {
		if (files[p]) continue;
		if (GLYPH.test(p)) {
			const bytes = readFileSync(join(tree, p));
			writeSync(glyphs, bytes);
			files[p] = [bytes.length, offset];
			offset += bytes.length;
		} else {
			bundled.push(p);
			files[p] = [size(p), name];
		}
	}
	bundles[name] = {
		deps: [...(ENGINES[name] ?? []), ...deps[name]],
		bytes: bundled.length ? writeBundle(`packages/${name}.bundle`, bundled) : 0
	};
}
closeSync(glyphs);

// \usepackage{x} and \documentclass{x} name a file; the browser asks this map which bundle holds it
const owner = {};
for (const [file, name] of ownerByName) {
	if (file.endsWith('.sty')) owner[file.slice(0, -4)] = name;
	else if (file.endsWith('.cls')) owner[file] = name;
}
const biberFiles = join(engineDir, 'biber');
const biber = {
	program: statSync(join(engineDir, 'biber.wasm')).size,
	files: writeBundle('biber.bundle', filesUnder('.', biberFiles).sort(), biberFiles)
};
const manifest = Buffer.from(JSON.stringify({ files, bundles, owner, biber }));
writeFileSync(join(out, 'manifest.json'), brotli(manifest));
for (const name of [...Object.keys(ENGINES), 'metafont', 'biber'].flatMap((e) => [`${e}.mjs`, `${e}.wasm`]))
	writeFileSync(join(out, name), brotli(readFileSync(join(engineDir, name))));

const stored = (dir) =>
	readdirSync(dir, { withFileTypes: true }).reduce(
		(sum, e) => sum + (e.isDirectory() ? stored(join(dir, e.name)) : statSync(join(dir, e.name)).size),
		0
	);
console.log(
	`${Object.keys(files).length} files, ${Object.values(bundles).filter((b) => b.bytes).length} package bundles, ` +
		`glyphs ${(offset / 1e6).toFixed(1)} MB, stored ${(stored(out) / 1e6).toFixed(1)} MB`
);
