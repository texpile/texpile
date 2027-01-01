// the fonts that come as a Metafont source alone, such as bbm and cmbright, drawn as TeX Live's mktexpk draws them
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { TEX_ENV } from '../engine/texEngines';
import { WasmProgram } from '../engine/wasmProgram';
import { EngineDownload } from '../engineDownload';
import type { InstallFailure } from './packageInstaller';
import { TEXLIVE_ROOT, type BundledFile, type EngineFs, type TexTree } from '../texTree';

type Metafont = {
	ENV: Record<string, string>;
	FS: EngineFs & { mount(type: unknown, opts: { root: string; fs: EngineFs }, at: string): void };
	PROXYFS: unknown;
	callMain(args: string[]): number;
};

export type MissingFont = { name: string; dpi: number; magnification: string };

const ENV = {
	...TEX_ENV,
	MFBASES: '/texlive/texmf-var/web2c/metafont:'
};
// what mktexpk picks for pdfTeX's 600 dpi
const MODE = 'ljfour';
const COMMAND = /^mktexpk .*--mag (\S+) .*--dpi (\d+) (\S+)$/gm;

/** the fonts a run asked for in its missfont.log */
export function missingFonts(log: string): MissingFont[] {
	const found = [...log.matchAll(COMMAND)].map(([, magnification, dpi, name]) => ({ name, dpi: Number(dpi), magnification }));
	return [...new Map(found.map((font) => [`${font.name}.${font.dpi}`, font])).values()];
}

export class BitmapFonts {
	private program: Promise<WasmProgram<Metafont>> | null = null;
	private readonly tried = new Set<string>();
	/** why the last fonts were not drawn, when the download was at fault */
	failure: InstallFailure | null = null;

	constructor(
		private readonly tree: TexTree,
		private readonly fs: EngineFs,
		private readonly tell: (news: CompileNews) => void
	) {}

	/** true when a font came in and the run is worth repeating */
	async make(missing: MissingFont[]): Promise<boolean> {
		const wanted = missing.filter(({ name, dpi }) => this.tree.pathOf(`${name}.mf`) && !this.tried.has(`${name}.${dpi}`));
		this.failure = null;
		if (!wanted.length) return false;
		const names = [...new Set(wanted.map((font) => font.name))].join(', ');
		this.tell({ installing: names });
		try {
			return await this.drawAll(wanted);
		} catch (err) {
			// tried again at the next compile
			this.program = null;
			this.failure = { file: names, detail: err instanceof Error ? err.message : String(err) };
			return false;
		}
	}

	private async drawAll(wanted: MissingFont[]): Promise<boolean> {
		this.program ??= WasmProgram.fetch<Metafont>('metafont', new EngineDownload());
		const program = await this.program;
		const made: BundledFile[] = [];
		for (const font of wanted) {
			this.tried.add(`${font.name}.${font.dpi}`);
			const bitmap = await this.draw(program, font);
			if (bitmap) made.push([`fonts/pk/${MODE}/${font.name}/${font.name}.${font.dpi}pk`, bitmap]);
		}
		this.tree.install(made, []);
		return made.length > 0;
	}

	private async start(program: WasmProgram<Metafont>): Promise<Metafont> {
		const metafont = await program.start('/bin/metafont', ENV);
		// kpathsea stops when its own program is not there
		metafont.FS.mkdir('/bin');
		metafont.FS.writeFile('/bin/metafont', '');
		return metafont;
	}

	private async draw(program: WasmProgram<Metafont>, { name, magnification }: MissingFont): Promise<Uint8Array | null> {
		const metafont = await this.start(program);
		metafont.FS.mkdir(TEXLIVE_ROOT);
		metafont.FS.mount(metafont.PROXYFS, { root: TEXLIVE_ROOT, fs: this.fs }, TEXLIVE_ROOT);
		metafont.callMain(['mf', '-progname=mf', `\\mode:=${MODE}; mag:=${magnification}; nonstopmode; input ${name}`]);
		const drawn = metafont.FS.readdir('/').find((file) => file.startsWith(`${name}.`) && file.endsWith('gf'));
		if (!drawn) return null;
		const packer = await this.start(program);
		packer.FS.writeFile('/font.gf', metafont.FS.readFile(`/${drawn}`));
		packer.callMain(['gftopk', './font.gf', 'font.pk']);
		return packer.FS.analyzePath('/font.pk').exists ? packer.FS.readFile('/font.pk') : null;
	}
}
