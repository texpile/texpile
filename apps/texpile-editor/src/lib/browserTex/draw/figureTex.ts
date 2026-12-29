// one picture at a time through pdfTeX in the browser, on a format that holds its document's preamble
import { lastWords, logErrors } from '../../../../../../electron/src/draw/drawLog';
import { preambleHead } from '../../../../../../electron/src/draw/preambleHead';
import type { EngineResult } from '$lib/draw/tikz/tikzResult';
import { TEX_ENGINES } from '../texEngines';
import { texSources, type ProjectFiles, type WarmTex } from '../warmTex';
import { formatJob, IMAGES_FILE, imagesFile, PICTURE_JOB, RESULT_FILE } from './captureMacros';
import { drawnPicture } from './drawResult';
import { TexFonts } from './texFonts';

export type FigureJob = {
	preamble: string;
	picture: string;
	/** null while they are as the last job had them */
	files: ProjectFiles | null;
	learned: string[];
};

const DRAW_ROOT = '/draw';
const JOB = 'figure';

export class FigureTex {
	private preamble: string | null = null;
	private preambleLog = '';
	private images = '';
	private files: ProjectFiles = {};
	private readonly fonts: TexFonts;

	private constructor(private readonly tex: WarmTex) {
		this.fonts = new TexFonts({ find: (name) => tex.tree.pathOf(name), read: (path) => tex.fs.readFile(path) });
	}

	static async start(tex: WarmTex, learned: string[]): Promise<FigureTex> {
		await tex.tree.prefetch([], learned);
		tex.fs.mkdir(DRAW_ROOT);
		tex.fs.mkdir(`${DRAW_ROOT}/work`);
		return new FigureTex(tex);
	}

	private write(name: string, text: string): void {
		this.tex.fs.writeFile(`${DRAW_ROOT}/${name}`, text);
	}

	private read(name: string): Uint8Array | null {
		const path = `${DRAW_ROOT}/${name}`;
		return this.tex.fs.analyzePath(path).exists ? this.tex.fs.readFile(path) : null;
	}

	private readText(name: string): string {
		return new TextDecoder('latin1').decode(this.read(name) ?? new Uint8Array());
	}

	private run(...args: string[]): string {
		this.tex.fs.chdir(DRAW_ROOT);
		this.tex.run(['pdflatex', '--progname=pdflatex', '--no-shell-escape', '--interaction=nonstopmode', `--jobname=${JOB}`, ...args]);
		return this.readText(`${JOB}.log`);
	}

	private async loadPreamble({ preamble, learned }: FigureJob): Promise<void> {
		const head = preambleHead(preamble);
		await this.tex.tree.prefetch([head, ...texSources(this.files)], learned);
		this.write('preamble.tex', formatJob(head));
		if (this.read(`${JOB}.fmt`)) this.tex.fs.unlink(`${DRAW_ROOT}/${JOB}.fmt`);
		this.preamble = null;
		const log = this.run('--ini', `&${TEX_ENGINES.pdflatex.format.replace(/\.fmt$/, '')}`, 'preamble.tex');
		if (!this.read(`${JOB}.fmt`)) throw new Error(lastWords(log));
		this.preamble = preamble;
		this.preambleLog = log;
	}

	private drawOnce(): { log: string; notes: string; dvi: Uint8Array | null } {
		for (const name of [`${JOB}.dvi`, RESULT_FILE]) if (this.read(name)) this.tex.fs.unlink(`${DRAW_ROOT}/${name}`);
		const log = this.run(`--fmt=${JOB}`, `${JOB}.tex`);
		return { log, notes: this.readText(RESULT_FILE), dvi: this.read(`${JOB}.dvi`) };
	}

	async draw(job: FigureJob): Promise<EngineResult> {
		const started = performance.now();
		if (job.files) {
			this.files = job.files;
			this.tex.writeProject(job.files);
			this.images = '';
			this.write(IMAGES_FILE, '');
		}
		if (this.preamble !== job.preamble) await this.loadPreamble(job);
		this.write('work/picture.tex', job.picture);
		this.write(`${JOB}.tex`, PICTURE_JOB);
		let run = this.drawOnce();
		const images = imagesFile(run.notes, this.images);
		if (images) {
			this.images = images;
			this.write(IMAGES_FILE, images);
			run = this.drawOnce();
		}
		const { open, ...drawn } = drawnPicture(run.notes, run.dvi, this.fonts);
		const errors = [...logErrors(this.preambleLog), ...logErrors(run.log)];
		this.preambleLog = '';
		if (open) errors.unshift({ message: 'The picture leaves a brace or an environment open.', line: null });
		return {
			...drawn,
			errors: errors.map((e) => e.message),
			errorLines: errors.map((e) => e.line),
			stop: false,
			ms: performance.now() - started
		};
	}

	font(path: string): Uint8Array {
		return this.tex.fs.readFile(path);
	}
}
