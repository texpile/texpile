// pdfTeX compiled to WebAssembly, started once and run any number of times over the same files
import { EngineDownload } from './engineDownload';
import { TEXLIVE_WEB_URL } from './texliveWebRelease';
import { TexTree, type EngineFs } from './texTree';
import type { TexManifest } from './texManifest';

export type TexEngine = {
	FS: EngineFs;
	HEAPU8: Uint8Array;
	callMain(args: string[]): number;
	_flush_streams(): void;
};

type EngineFactory = (options: Record<string, unknown>) => Promise<TexEngine & { ENV: Record<string, string> }>;

const TEX_ENV = {
	TEXMFDIST: '/texlive/texmf-dist',
	TEXMFVAR: '/texlive/texmf-var',
	TEXMFSYSVAR: '/texlive/texmf-var',
	TEXMFCNF: '/texlive/texmf-dist/web2c',
	TEXMFLOG: '/tmp/texmf.log'
};

export const PROJECT_ROOT = '/project';
export const PDFLATEX_FORMAT = '/texlive/texmf-var/web2c/pdftex/pdflatex.fmt';
// busytex restores the engine's static data from this much of the heap after every run
const HEAP_START = 2 ** 26;

export type ProjectFiles = Record<string, Uint8Array | string>;

type StartOptions = {
	env?: Record<string, string>;
	/** each line the engine prints to its terminal */
	said?: (line: string) => void;
	download?: EngineDownload;
};

export class WarmTex {
	private readonly heapStart: Uint8Array;
	private written = new Set<string>();

	private constructor(
		private readonly engine: TexEngine,
		readonly tree: TexTree
	) {
		this.heapStart = engine.HEAPU8.slice(0, HEAP_START);
	}

	static async start({ env = {}, said = () => {}, download = new EngineDownload() }: StartOptions = {}): Promise<WarmTex> {
		const [manifest, engineModule] = await Promise.all([
			fetch(`${TEXLIVE_WEB_URL}manifest.json`).then((r) => r.json() as Promise<TexManifest>),
			import(/* @vite-ignore */ `${TEXLIVE_WEB_URL}busytex.mjs`) as Promise<{ default: EngineFactory }>
		]);
		const engine = await engineModule.default({
			thisProgram: '/bin/busytex',
			noInitialRun: true,
			preRun: [(m: { ENV: Record<string, string> }) => Object.assign(m.ENV, TEX_ENV, env)],
			print: said,
			printErr: () => {}
		});
		// kpathsea finds TeX Live from the program's own path
		engine.FS.mkdir('/bin');
		engine.FS.writeFile('/bin/busytex', '');
		engine.FS.mkdir(PROJECT_ROOT);
		return new WarmTex(engine, new TexTree(engine.FS, manifest, TEXLIVE_WEB_URL, download));
	}

	get fs(): EngineFs {
		return this.engine.FS;
	}

	run(args: string[]): void {
		try {
			this.engine.callMain(args.slice());
			this.engine._flush_streams();
		} finally {
			this.engine.HEAPU8.fill(0);
			this.engine.HEAPU8.set(this.heapStart);
		}
	}

	/** the project folder holds exactly these files, and what TeX wrote there */
	writeProject(files: ProjectFiles): void {
		const rels = Object.keys(files).filter((rel) => !rel.split('/').includes('..'));
		for (const rel of this.written) if (!(rel in files)) this.fs.unlink(`${PROJECT_ROOT}/${rel}`);
		for (const rel of rels) {
			const parts = rel.split('/');
			for (let i = 1; i < parts.length; i++) {
				const dir = `${PROJECT_ROOT}/${parts.slice(0, i).join('/')}`;
				if (!this.fs.analyzePath(dir).exists) this.fs.mkdir(dir);
			}
			this.fs.writeFile(`${PROJECT_ROOT}/${rel}`, files[rel]);
		}
		this.written = new Set(rels);
	}
}

/** the sources whose \usepackage lines say which bundles a run needs */
export function texSources(files: ProjectFiles): string[] {
	return Object.entries(files)
		.filter(([rel, content]) => typeof content === 'string' && /\.(tex|sty|cls|ltx)$/.test(rel))
		.map(([, content]) => content as string);
}
