// one of the browser's engines run in Node over an installed tree, as lualatex.mjs and xelatex.mjs make their files
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HEAP_START, TEX_ENV, TEXLIVE_FILE_TIME } from '../../../apps/texpile-editor/src/lib/browserTex/engine/texEngines.ts';

const FOLDERS = ['texmf-dist/tex', 'texmf-dist/fonts', 'texmf-dist/web2c', 'texmf-var/tex', 'texmf-var/fonts'];

export async function startTreeEngine(tree, engineDir, program) {
	const { default: start } = await import(pathToFileURL(resolve(engineDir, `${program}.mjs`)).href);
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
		said.length = 0;
		engine.callMain(args);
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
		FS.utime(`/texlive/${rel}`, TEXLIVE_FILE_TIME, TEXLIVE_FILE_TIME);
	}

	/** what a run wrote under rel, into the tree */
	function copyOut(rel, wanted = () => true) {
		for (const name of FS.readdir(`/texlive/${rel}`).filter((n) => !n.startsWith('.'))) {
			const path = `${rel}/${name}`;
			if (FS.isDir(FS.stat(`/texlive/${path}`).mode)) copyOut(path, wanted);
			else if (wanted(path)) {
				mkdirSync(join(tree, rel), { recursive: true });
				writeFileSync(join(tree, path), FS.readFile(`/texlive/${path}`));
				console.log(path, FS.stat(`/texlive/${path}`).size);
			}
		}
	}

	FS.mkdir('/bin');
	FS.writeFile('/bin/busytex', '');
	FOLDERS.forEach(copyIn);
	FS.writeFile('/texlive/texmf-dist/ls-R', readFileSync(join(tree, 'texmf-dist/ls-R')));
	FS.mkdir('/work');
	FS.chdir('/work');
	return { FS, said, run, copyOut };
}
