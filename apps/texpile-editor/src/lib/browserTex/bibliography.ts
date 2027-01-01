// the .bbl of a run, by biber or bibtex8, made again when what it is made from has changed
import { bibFilesOfBcf } from './biber/bcfFile';
import { PROJECT_ROOT, type WarmTex } from './warmTex';

const BIB_LINES = /^\\(?:citation|bibdata|bibstyle)\{.*$/gm;
// what biber reads beside the files the .bcf names
const BIBER_READS = /\.(bib|bltxml|conf)$/;

/** what bibtex reads from the .aux; a change means the .bbl is stale */
function bibtexInput(aux: string): string {
	return (aux.match(BIB_LINES) ?? []).join('\n');
}

/** the .bib files the .aux names; latexmk leaves a shipped .bbl alone when one of them is missing */
export function bibFilesOf(aux: string): string[] {
	const names = [...aux.matchAll(/^\\bibdata\{([^}]*)\}/gm)].flatMap(([, list]) => list.split(','));
	return names.map((name) => name.trim().replace(/(\.bib)?$/, '.bib'));
}

export class Bibliography {
	private made: { input: string; job: string; bbl: string | null } | null = null;

	constructor(private readonly tex: WarmTex) {}

	/** the project's files are back as shipped: its own .bbl gives way to the one made before */
	restore(job: string): void {
		const { fs } = this.tex;
		if (this.exists(`${job}.bcf`)) fs.unlink(`${PROJECT_ROOT}/${job}.bcf`);
		if (this.made?.job === job && this.made.bbl !== null) fs.writeFile(`${PROJECT_ROOT}/${job}.bbl`, this.made.bbl);
	}

	/** true when a new .bbl came in; `starting` is called before a tool runs */
	async update(job: string, aux: string, starting: () => void): Promise<boolean> {
		const bcf = this.written(`${job}.bcf`);
		const files = bcf === null ? bibFilesOf(aux) : bibFilesOfBcf(bcf);
		if (bcf === null && !files.length) return false;
		// an arXiv source ships its .bbl without the .bib
		if (files.some((file) => !this.pathOf(file)) && (bcf === null || this.exists(`${job}.bbl`))) return false;
		const input = [job, bcf ?? bibtexInput(aux), ...files.map((file) => this.source(file))].join('\n');
		if (input === this.made?.input) return false;
		if (bcf !== null) await this.tex.biber.ready();
		starting();
		if (bcf === null) this.tex.run(['bibtex8', '--8bit', job]);
		else await this.runBiber(job, bcf, files);
		const bbl = this.written(`${job}.bbl`);
		this.made = { input, job, bbl };
		return bbl !== null;
	}

	private async runBiber(job: string, bcf: string, named: string[]): Promise<void> {
		const { fs, biber } = this.tex;
		const files = new Map<string, Uint8Array>([[`${job}.bcf`, new TextEncoder().encode(bcf)]]);
		for (const file of [...this.projectFiles(), ...named]) {
			const path = this.pathOf(file);
			if (path) files.set(file, fs.readFile(path));
		}
		const { bbl, blg } = await biber.run(job, files);
		if (bbl !== null) fs.writeFile(`${PROJECT_ROOT}/${job}.bbl`, bbl);
		fs.writeFile(`${PROJECT_ROOT}/${job}.blg`, blg ?? '');
	}

	private projectFiles(folder = ''): string[] {
		const { fs } = this.tex;
		const names = fs.readdir(`${PROJECT_ROOT}/${folder}`).filter((name) => name !== '.' && name !== '..');
		return names.flatMap((name) => {
			const file = folder + name;
			if (fs.isDir(fs.stat(`${PROJECT_ROOT}/${file}`).mode)) return this.projectFiles(`${file}/`);
			return BIBER_READS.test(name) ? [file] : [];
		});
	}

	private exists(file: string): boolean {
		return this.tex.fs.analyzePath(`${PROJECT_ROOT}/${file}`).exists;
	}

	/** the project's own file, else TeX Live's */
	private pathOf(file: string): string | null {
		return this.exists(file) ? `${PROJECT_ROOT}/${file}` : this.tex.tree.pathOf(file);
	}

	private source(file: string): string | null {
		const path = this.pathOf(file);
		return path && this.tex.fs.readFile(path, { encoding: 'utf8' });
	}

	/** what a run wrote */
	private written(file: string): string | null {
		return this.exists(file) ? this.tex.fs.readFile(`${PROJECT_ROOT}/${file}`, { encoding: 'utf8' }) : null;
	}
}
