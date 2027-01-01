// The formats of pdfLaTeX and XeLaTeX with the hyphenation of every language in TeX Live, made by the tree's own engines
// over the English-only ones. They stay unpacked: brotli makes them smaller than gzip inside brotli.
//   node scripts/texlive/web/formats.mjs <texlive-dir>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { TEXLIVE_YEAR } from '../../../electron/src/texlive/texliveRelease.ts';

if (!process.argv[2]) throw new Error('usage: formats.mjs <texlive-dir>');
const tree = resolve(process.argv[2]);
const packages = `https://dl.texpile.com/vendor/ctan/${TEXLIVE_YEAR}/`;
const work = mkdtempSync(join(tmpdir(), 'formats-'));

async function download(path) {
	const response = await fetch(packages + path);
	if (!response.ok) throw new Error(`${path}: ${response.status}`);
	return Buffer.from(await response.arrayBuffer());
}

const list = execFileSync('xz', ['-dc'], { input: await download('tlpkg/texlive.tlpdb.xz'), maxBuffer: 2 ** 28 }).toString('latin1');
const entries = new Map(list.split('\n\n').map((entry) => [/^name (.*)$/m.exec(entry)?.[1], entry]));
const wanted = new Set([...entries.keys()].filter((name) => /^hyphen-[a-z]+$/.test(name)));
// a set hands out what is added on the way
for (const name of wanted) for (const [, other] of entries.get(name).matchAll(/^depend ([\w-]+)$/gm)) wanted.add(other);

copyFileSync(join(tree, 'texmf-var/tex/generic/config/language.dat'), join(work, 'language.dat'));
await Promise.all(
	[...wanted].map(async (name) => {
		const entry = entries.get(name);
		const archive = await download(`archive/${name}.r${/^revision (\d+)$/m.exec(entry)[1]}.tar.xz`);
		if (createHash('sha512').update(archive).digest('hex') !== /^containerchecksum (\w+)$/m.exec(entry)[1])
			throw new Error(`${name}: wrong checksum`);
		execFileSync('tar', ['-xJ', '-C', work], { input: archive });
	})
);
for (const name of [...wanted].sort())
	for (const [line] of entries.get(name).matchAll(/^execute AddHyphen.*$/gm)) {
		const said = Object.fromEntries([...line.matchAll(/(\w+)=(\S*)/g)].map(([, key, value]) => [key, value]));
		const synonyms = (said.synonyms ?? '').split(',').filter(Boolean);
		appendFileSync(join(work, 'language.dat'), [`${said.name} ${said.file}`, ...synonyms.map((other) => `=${other}`), ''].join('\n'));
	}

const env = { ...process.env, TEXINPUTS: `${work}:${work}/tex//:`, PATH: `${tree}/bin/x86_64-linux:${process.env.PATH}` };
for (const [engine, name, ...options] of [
	['pdftex', 'pdflatex', '-translate-file=cp227.tcx', '*pdflatex.ini'],
	['xetex', 'xelatex', '-etex', 'xelatex.ini']
]) {
	execFileSync(engine, ['-ini', `-jobname=${name}`, `-progname=${name}`, '-halt-on-error', ...options], {
		cwd: work,
		env,
		stdio: 'ignore'
	});
	const format = gunzipSync(readFileSync(join(work, `${name}.fmt`)));
	writeFileSync(join(tree, `texmf-var/web2c/${engine}/${name}.fmt`), format);
	console.log(`${name}.fmt`, format.length);
}
