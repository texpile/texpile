// worker entry: Typst in the browser, one compiler kept warm for every compile of the session
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { EngineDownload } from '$lib/browserTex/engineDownload';
import type { ProjectFiles } from '$lib/browserTex/warmTex';
import { TYPST_FONTS, TYPST_WEB_BYTES, TYPST_WEB_URL } from './typstWebRelease';

export type TypstCompileRequest = { main: string; files: ProjectFiles };

/** range is "line:column-line:column" from 0, empty where Typst gives no place */
export type TypstProblem = { path: string; range: string; severity: string; message: string };

export type TypstCompileReply = { pdf: Uint8Array | null; problems: TypstProblem[] } | { failure: string };

type Compiler = {
	reset_shadow(): void;
	map_shadow(path: string, content: Uint8Array): boolean;
	compile(main: string, inputs: null, format: 'pdf', diagnostics: number): { result?: Uint8Array; diagnostics?: TypstProblem[] };
	evict_cache(maxAge: number): void;
};

type PackageSpec = { namespace: string; name: string; version: string };

type CompilerModule = {
	default(from: { module_or_path: Promise<Response> }): Promise<unknown>;
	TypstCompilerBuilder: new () => {
		set_access_model(
			context: null,
			mtime: () => number,
			isFile: () => boolean,
			realPath: (path: string) => string,
			readAll: () => Uint8Array
		): Promise<void>;
		set_package_registry(context: null, resolve: (spec: PackageSpec) => string): Promise<void>;
		add_raw_font(font: Uint8Array): Promise<void>;
		build(): Promise<Compiler>;
	};
};

const STRUCTURED_DIAGNOSTICS = 3;
const KEPT_COMPILES = 30;

let warm: Promise<Compiler> | null = null;

function tell(news: CompileNews): void {
	self.postMessage({ news });
}

async function start(): Promise<Compiler> {
	const download = new EngineDownload((received) => tell({ received }));
	download.expect(TYPST_WEB_BYTES);
	const fonts = TYPST_FONTS.map((name) => download.bytes(`${TYPST_WEB_URL}fonts/${name}`));
	const typst = (await import(/* @vite-ignore */ `${TYPST_WEB_URL}compiler.mjs`)) as CompilerModule;
	await typst.default({ module_or_path: download.fetch(`${TYPST_WEB_URL}compiler.wasm`) });
	const builder = new typst.TypstCompilerBuilder();
	// every file is mapped before the compile; one asked for here is missing
	await builder.set_access_model(
		null,
		() => 0,
		() => true,
		(path) => path,
		() => {
			throw new Error('file not found');
		}
	);
	await builder.set_package_registry(null, () => {
		throw new Error('packages');
	});
	for (const font of await Promise.all(fonts)) await builder.add_raw_font(font);
	return builder.build();
}

async function compile({ main, files }: TypstCompileRequest): Promise<TypstCompileReply> {
	warm ??= start();
	const compiler = await warm;
	compiler.reset_shadow();
	const utf8 = new TextEncoder();
	for (const [rel, content] of Object.entries(files))
		compiler.map_shadow(`/${rel}`, typeof content === 'string' ? utf8.encode(content) : content);
	tell({ step: 'typeset' });
	const { result, diagnostics } = compiler.compile(`/${main}`, null, 'pdf', STRUCTURED_DIAGNOSTICS);
	compiler.evict_cache(KEPT_COMPILES);
	return { pdf: result ?? null, problems: diagnostics ?? [] };
}

self.onmessage = async (e: MessageEvent<TypstCompileRequest>) => {
	try {
		const reply = await compile(e.data);
		self.postMessage(reply, { transfer: 'pdf' in reply && reply.pdf ? [reply.pdf.buffer] : [] });
	} catch (err) {
		self.postMessage({ failure: err instanceof Error ? err.message : String(err) } satisfies TypstCompileReply);
	}
};
