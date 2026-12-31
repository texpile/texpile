// the engine, bibtex8 and makeindex in the order latexmk would run them, rerunning while the .aux moves
import type { CompileNews } from '$lib/preview/waiting/compileProgress.svelte';
import { TEX_ENGINES } from './engine/texEngines';
import { PROJECT_ROOT, type WarmTex } from './warmTex';

export type TexRunResult = {
	pdf: Uint8Array | null;
	log: string;
	blg: string | null;
	synctex: string | null;
	needsBiber: boolean;
};

const MAX_PASSES = 5;
const RERUN = /Rerun to get|Rerun LaTeX|may have changed\.\s*Rerun|Please rerun LaTeX/;
const BIB_LINES = /^\\(?:citation|bibdata|bibstyle)\{.*$/gm;

/** what bibtex reads from the .aux; a change means the .bbl is stale */
export function bibtexInput(aux: string): string {
	return (aux.match(BIB_LINES) ?? []).join('\n');
}

/** the .bib files the .aux names; latexmk leaves a shipped .bbl alone when one of them is missing */
export function bibFilesOf(aux: string): string[] {
	const names = [...aux.matchAll(/^\\bibdata\{([^}]*)\}/gm)].flatMap(([, list]) => list.split(','));
	return names.map((name) => name.trim().replace(/(\.bib)?$/, '.bib'));
}

/** another pass is due: the .aux moved or the log asks for one */
export function wantsRerun(auxBefore: string, auxAfter: string, log: string): boolean {
	return auxBefore !== auxAfter || RERUN.test(log);
}

export class TexRunner {
	private bibtexRanOn: string | null = null;
	private indexRanOn: string | null = null;

	constructor(
		private readonly tex: WarmTex,
		private readonly tell: (news: CompileNews) => void = () => {}
	) {}

	private read(path: string): string | null {
		const fs = this.tex.fs;
		return fs.analyzePath(path).exists ? fs.readFile(path, { encoding: 'utf8' }) : null;
	}

	private exists(file: string): boolean {
		return this.tex.fs.analyzePath(`${PROJECT_ROOT}/${file}`).exists;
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

	compile(main: string): TexRunResult {
		const fs = this.tex.fs;
		fs.chdir(PROJECT_ROOT);
		const job = main.replace(/^.*\//, '').replace(/\.tex$/, '');
		const { command, format } = TEX_ENGINES[this.tex.name];
		const args = [...command, '--interaction=nonstopmode', '--synctex=-1', '--fmt', format, main];
		const pdfPath = `${PROJECT_ROOT}/${job}.pdf`;
		const xdvPath = `${PROJECT_ROOT}/${job}.xdv`;
		for (const made of [pdfPath, xdvPath]) if (fs.analyzePath(made).exists) fs.unlink(made);
		let aux = this.auxText();
		let needsBiber = false;
		for (let pass = 1; pass <= MAX_PASSES; pass++) {
			this.tell({ step: 'typeset', pass });
			this.tex.run(args);
			const next = this.auxText();
			const mainAux = this.read(`${PROJECT_ROOT}/${job}.aux`) ?? '';
			let again = wantsRerun(aux, next, this.read(`${PROJECT_ROOT}/${job}.log`) ?? '');
			aux = next;
			needsBiber = this.exists(`${job}.bcf`) && !this.exists(`${job}.bbl`) && !mainAux.includes('\\bibdata');
			const bib = bibtexInput(mainAux);
			const bibFiles = bibFilesOf(mainAux);
			const bibThere = bibFiles.length > 0 && bibFiles.every((file) => this.exists(file));
			const bibInput = [job, bib, ...bibFiles.map((file) => this.read(`${PROJECT_ROOT}/${file}`))].join('\n');
			if (bibThere && bibInput !== this.bibtexRanOn) {
				this.tell({ step: 'bibliography', pass });
				this.tex.run(['bibtex8', '--8bit', job]);
				this.bibtexRanOn = bibInput;
				again = true;
			}
			const idx = this.read(`${PROJECT_ROOT}/${job}.idx`);
			if (idx !== null && idx !== this.indexRanOn) {
				this.tex.run(['makeindex', `${job}.idx`]);
				this.indexRanOn = idx;
				again = true;
			}
			if (!again) break;
		}
		if (fs.analyzePath(xdvPath).exists) this.tex.run(['xdvipdfmx', '-q', `${job}.xdv`]);
		return {
			pdf: fs.analyzePath(pdfPath).exists ? (fs.readFile(pdfPath) as Uint8Array) : null,
			log: this.read(`${PROJECT_ROOT}/${job}.log`) ?? '',
			blg: this.read(`${PROJECT_ROOT}/${job}.blg`),
			synctex: this.read(`${PROJECT_ROOT}/${job}.synctex`),
			needsBiber
		};
	}
}
