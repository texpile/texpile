// Typst in the browser, one compiler kept warm by the worker that started it
import { EngineDownload } from '$lib/browserTex/engineDownload';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import { TypstPackages, type PackageSpec } from './typstPackages';
import { TYPST_FONTS, TYPST_WEB_BYTES, TYPST_WEB_URL } from './typstWebRelease';

/** range is "line:column-line:column" from 0, empty where Typst gives no place; package is empty for the project's own files */
export type TypstProblem = { package: string; path: string; range: string; severity: string; message: string };

type Compiler = {
	reset_shadow(): void;
	map_shadow(path: string, content: Uint8Array): boolean;
	compile(main: string, inputs: null, format: 'pdf' | 'vector', diagnostics: number): { result?: Uint8Array; diagnostics?: TypstProblem[] };
	evict_cache(maxAge: number): void;
};

type CompilerModule = {
	default(from: { module_or_path: Promise<Response> }): Promise<unknown>;
	ProxyContext: new (context: object) => { untar(archive: Uint8Array, each: (path: string, content: Uint8Array) => void): void };
	TypstCompilerBuilder: new () => {
		set_access_model(
			context: null,
			mtime: () => number,
			isFile: (path: string) => boolean,
			realPath: (path: string) => string,
			readAll: (path: string) => Uint8Array
		): Promise<void>;
		set_package_registry(context: null, resolve: (spec: PackageSpec) => string): Promise<void>;
		add_raw_font(font: Uint8Array): Promise<void>;
		build(): Promise<Compiler>;
	};
};

const STRUCTURED_DIAGNOSTICS = 3;
const KEPT_COMPILES = 30;

export class TypstCompiler {
	private constructor(private readonly compiler: Compiler) {}

	/** `tell` gets the share of the download that has arrived, 0 to 1 */
	static async start(tell?: (share: number) => void): Promise<TypstCompiler> {
		const download = new EngineDownload(tell);
		download.expect(TYPST_WEB_BYTES);
		const fonts = TYPST_FONTS.map((name) => download.bytes(`${TYPST_WEB_URL}fonts/${name}`));
		const typst = (await import(/* @vite-ignore */ `${TYPST_WEB_URL}compiler.mjs`)) as CompilerModule;
		await typst.default({ module_or_path: download.fetch(`${TYPST_WEB_URL}compiler.wasm`) });
		const archives = new typst.ProxyContext({});
		const packages = new TypstPackages((archive, each) => archives.untar(archive, each));
		const builder = new typst.TypstCompilerBuilder();
		// the project's files are mapped before the compile; one asked for here is a package's, or missing
		await builder.set_access_model(
			null,
			() => 0,
			() => true,
			(path) => path,
			(path) => {
				const content = packages.files.get(path);
				if (!content) throw new Error('file not found');
				return content;
			}
		);
		await builder.set_package_registry(null, (spec) => packages.folderOf(spec));
		for (const font of await Promise.all(fonts)) await builder.add_raw_font(font);
		return new TypstCompiler(await builder.build());
	}

	compile(main: string, files: ProjectFiles, format: 'pdf' | 'vector'): { result: Uint8Array | null; problems: TypstProblem[] } {
		const utf8 = new TextEncoder();
		this.compiler.reset_shadow();
		for (const [rel, content] of Object.entries(files))
			this.compiler.map_shadow(`/${rel}`, typeof content === 'string' ? utf8.encode(content) : content);
		const { result, diagnostics } = this.compiler.compile(`/${main}`, null, format, STRUCTURED_DIAGNOSTICS);
		this.compiler.evict_cache(KEPT_COMPILES);
		return { result: result ?? null, problems: diagnostics ?? [] };
	}
}
