// a program compiled to WebAssembly, downloaded once and started any number of times
import type { EngineDownload } from '../engineDownload';
import { TEXLIVE_WEB_URL } from '../texliveWebRelease';

type Factory<Program> = (options: Record<string, unknown>) => Promise<Program>;
type Running = { ENV: Record<string, string>; callMain(args: string[]): number };

export class WasmProgram<Program extends Running> {
	private constructor(
		private readonly factory: Factory<Program>,
		private readonly module: WebAssembly.Module
	) {}

	static async fetch<Program extends Running>(name: string, download: EngineDownload): Promise<WasmProgram<Program>> {
		const script = import(/* @vite-ignore */ `${TEXLIVE_WEB_URL}${name}.mjs`) as Promise<{ default: Factory<Program> }>;
		const bytes = await download.bytes(`${TEXLIVE_WEB_URL}${name}.wasm`);
		return new WasmProgram((await script).default, await WebAssembly.compile(bytes as Uint8Array<ArrayBuffer>));
	}

	/** `said` gets each line it prints */
	start(thisProgram: string, env: Record<string, string>, said: (line: string) => void = () => {}): Promise<Program> {
		return this.factory({
			thisProgram,
			instantiateWasm: (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void) => {
				void WebAssembly.instantiate(this.module, imports).then((instance) => done(instance, this.module));
				return {};
			},
			preRun: [(program: Program) => Object.assign(program.ENV, env)],
			print: said,
			printErr: () => {}
		});
	}
}
