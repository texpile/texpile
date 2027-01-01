// the engine, biber or bibtex8, and makeindex in the order latexmk would run them, rerunning while the .aux moves
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { TEX_ENGINES } from './engine/texEngines';
import { Bibliography } from './bibliography';
import { missingFonts, type MissingFont } from './packages/bitmapFonts';
import { PROJECT_ROOT, type WarmTex } from './warmTex';

export type TexRunResult = {
	pdf: Uint8Array | null;
	log: string;
	blg: string | null;
	synctex: string | null;
	missingFonts: MissingFont[];
};

// kpathsea writes the commands that would make a font there is no file for
const FONTS_ASKED = `${PROJECT_ROOT}/missfont.log`;
const MAX_PASSES = 5;
const RERUN = /Rerun to get|Rerun LaTeX|may have changed\.\s*Rerun|Please rerun LaTeX/;

/** another pass is due: the .aux moved or the log asks for one */
export function wantsRerun(auxBefore: string, auxAfter: string, log: string): boolean {
	return auxBefore !== auxAfter || RERUN.test(log);
}

export class TexRunner {
	private readonly bibliography: Bibliography;
	private readonly indexesRanOn = new Map<string, string>();

	constructor(
		private readonly tex: WarmTex,
		private readonly tell: (news: CompileNews) => void = () => {}
	) {
		this.bibliography = new Bibliography(tex);
	}

	private read(path: string): string | null {
		const fs = this.tex.fs;
		return fs.analyzePath(path).exists ? fs.readFile(path, { encoding: 'utf8' }) : null;
	}

	/** every .aux under the project, \include'd chapters too */
	private auxText(dir = PROJECT_ROOT): string {
		const fs = this.tex.fs;
		let text = '';
		for (const name of fs.readdir(dir)) {
			if (name === '.' || name === '..') continue;
			const path = `${dir}/${name}`;
			if (fs.isDir(fs.stat(path).mode)) text += this.auxText(path);
			else if (name.endsWith('.aux')) text += this.read(path) ?? '';
		}
		return text;
	}

	/** every .idx that moved, as a document can have several indexes; true when one did */
	private makeIndexes(): boolean {
		const moved = this.tex.fs.readdir(PROJECT_ROOT).filter((name) => {
			const idx = name.endsWith('.idx') ? this.read(`${PROJECT_ROOT}/${name}`) : null;
			if (idx === null || idx === this.indexesRanOn.get(name)) return false;
			this.indexesRanOn.set(name, idx);
			return true;
		});
		for (const name of moved) this.tex.run(['makeindex', name]);
		return moved.length > 0;
	}

	async compile(main: string): Promise<TexRunResult> {
		const fs = this.tex.fs;
		fs.chdir(PROJECT_ROOT);
		const job = main.replace(/^.*\//, '').replace(/\.tex$/, '');
		const { command, format } = TEX_ENGINES[this.tex.name];
		const args = [...command, '--interaction=nonstopmode', '--synctex=-1', '--fmt', format, main];
		const pdfPath = `${PROJECT_ROOT}/${job}.pdf`;
		const xdvPath = `${PROJECT_ROOT}/${job}.xdv`;
		for (const made of [pdfPath, xdvPath, FONTS_ASKED]) if (fs.analyzePath(made).exists) fs.unlink(made);
		this.bibliography.restore(job);
		let aux = this.auxText();
		for (let pass = 1; pass <= MAX_PASSES; pass++) {
			this.tell({ step: 'typeset', pass });
			this.tex.run(args);
			const next = this.auxText();
			const mainAux = this.read(`${PROJECT_ROOT}/${job}.aux`) ?? '';
			let again = wantsRerun(aux, next, this.read(`${PROJECT_ROOT}/${job}.log`) ?? '');
			aux = next;
			if (await this.bibliography.update(job, mainAux, () => this.tell({ step: 'bibliography', pass }))) again = true;
			if (this.makeIndexes()) again = true;
			if (!again) break;
		}
		const failed = fs.analyzePath(xdvPath).exists && this.tex.run(['xdvipdfmx', `${job}.xdv`]) !== 0;
		const missing = missingFonts(this.read(FONTS_ASKED) ?? '');
		// a PDF is left behind in both cases, broken or with the text in those fonts gone
		if ((failed || missing.length) && fs.analyzePath(pdfPath).exists) fs.unlink(pdfPath);
		return {
			pdf: fs.analyzePath(pdfPath).exists ? (fs.readFile(pdfPath) as Uint8Array) : null,
			log: this.read(`${PROJECT_ROOT}/${job}.log`) ?? '',
			blg: this.read(`${PROJECT_ROOT}/${job}.blg`),
			synctex: this.read(`${PROJECT_ROOT}/${job}.synctex`),
			missingFonts: missing
		};
	}
}
