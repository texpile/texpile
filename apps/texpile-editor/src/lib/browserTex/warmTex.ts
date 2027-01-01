// TeX compiled to WebAssembly, started once and run any number of times over the same files
import { EngineDownload } from './engineDownload';
import { TEXLIVE_WEB_URL } from './texliveWebRelease';
import { HEAP_START, TEX_ENGINES, TEX_ENV } from './engine/texEngines';
import { TexTree, type EngineFs } from './texTree';
import { bundlesLoaded, bundleSize, bundleUrl, filesLoaded, type TexManifest } from './texManifest';
import { FontCaches } from './packages/fontCaches';
import { PackageInstaller } from './packages/packageInstaller';
import type { Engine } from '$lib/workspace/compileCommand';
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';

export type TexEngine = {
	FS: EngineFs;
	HEAPU8: Uint8Array;
	callMain(args: string[]): number;
	_flush_streams(): void;
};

type EngineFactory = (options: Record<string, unknown>) => Promise<TexEngine & { ENV: Record<string, string> }>;

export const PROJECT_ROOT = '/project';

export type ProjectFiles = Record<string, Uint8Array | string>;

type StartOptions = {
	name?: Engine;
	env?: Record<string, string>;
	/** each line the engine prints to its terminal */
	said?: (line: string) => void;
	tell?: (news: CompileNews) => void;
	/** what the first run is over, so its bundles come in beside the engine */
	sources?: string[];
};

export class WarmTex {
	private readonly heapStart: Uint8Array;
	private readonly fontCaches: FontCaches;
	private written = new Set<string>();

	private constructor(
		readonly name: Engine,
		private readonly engine: TexEngine,
		readonly tree: TexTree,
		readonly packages: PackageInstaller
	) {
		this.heapStart = engine.HEAPU8.slice(0, HEAP_START);
		this.fontCaches = new FontCaches(engine.FS);
	}

	static async start({ name = 'pdflatex', env = {}, said = () => {}, tell = () => {}, sources = [] }: StartOptions = {}): Promise<WarmTex> {
		const { bundle, bytes } = TEX_ENGINES[name];
		const download = new EngineDownload((received) => tell({ received }));
		const engineModule = import(/* @vite-ignore */ `${TEXLIVE_WEB_URL}${bundle}.mjs`) as Promise<{ default: EngineFactory }>;
		const manifest = (await (await fetch(`${TEXLIVE_WEB_URL}manifest.json`)).json()) as TexManifest;
		// all of the first run is expected before a byte of it is counted
		const program = `${TEXLIVE_WEB_URL}${bundle}.wasm`;
		download.begin(program, bytes);
		for (const early of bundlesLoaded(sources, manifest, bundle))
			download.begin(bundleUrl(early, TEXLIVE_WEB_URL), bundleSize(early, manifest));
		const engine = await (
			await engineModule
		).default({
			wasmBinary: await download.bytes(program),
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
		// the names of TeX Live's fonts ship with it; looking for a missing one would read every font
		engine.FS.mkdir('/config');
		engine.FS.mkdir('/config/luaotfload');
		engine.FS.writeFile('/config/luaotfload/luaotfload.conf', '[db]\nupdate-live = false\n');
		const tree = new TexTree(engine.FS, manifest, TEXLIVE_WEB_URL, bundle, download);
		return new WarmTex(name, engine, tree, new PackageInstaller(tree, tell));
	}

	get fs(): EngineFs {
		return this.engine.FS;
	}

	/** what the sources load, and the files earlier runs missed, in place before a run */
	async prepare(sources: string[], learned: string[]): Promise<void> {
		await Promise.all([this.tree.prefetch(sources, learned), this.fontCaches.restore(learned).catch(() => {})]);
		const missing = sources.flatMap(filesLoaded).filter((file) => !this.tree.pathOf(file) && !this.isProjectFile(file));
		await this.packages.install(missing.map((file) => [file]));
	}

	/** what the last run opened before it arrived or had to make, for the next visit to have in place */
	missed(): string[] {
		return [...this.tree.missed, ...this.fontCaches.keepNew()];
	}

	private isProjectFile(file: string): boolean {
		return [...this.written].some((rel) => rel === file || rel.endsWith(`/${file}`));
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
