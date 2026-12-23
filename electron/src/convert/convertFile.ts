// A .tex, .typ or .md file written as another format through the pandoc the writer installed, in two runs: pandoc reads
// the document, the window draws the pictures the format cannot show, and pandoc writes a new file beside the source
import { execFile } from 'node:child_process';
import { constants, existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { app } from 'electron';
import { findProgram } from '../shell/findProgram';
import { shellEnvReady } from '../shell/shellEnv';
import { resolveTinymist } from '../typstService';
import { numberFloats, numbersByChapter } from './floatNumbers';
import { TARGETS, type ConvertTarget } from './formats';
import { chapterAsDocument, graphicsPaths, isWholeDocument } from './latexSource';
import { shapeForMarkdown } from './markdownShape';
import type { PandocDocument } from './pandocTree';
import { holdsPictures, placeDrawn, pointPictures, takeOutPictures, type DrawnPicture, type PictureToDraw } from './pictures';
import { nameReferences, typstReferences } from './references';

export type ConvertSource = { root: string; file: string; mainFile: string | null; to: ConvertTarget };

type SourceDocument = {
	document: PandocDocument;
	/** where its pictures are looked for */
	folders: string[];
	/** LaTeX numbers its headings */
	numbered: boolean;
	/** a chapter: no title page or preamble of its own */
	part: boolean;
	/** the drawings that did not come along */
	leftOut?: 'TikZ' | 'CeTZ';
};
type Pending = SourceDocument & { source: ConvertSource; images: ReturnType<typeof pointPictures>['images'] };

const TIMEOUT_MS = 3 * 60_000;

/** what each window has read and not yet written */
const pending = new Map<number, Pending>();

type Output = { stdout: string; stderr: string };

function run(program: string, args: string[], cwd: string, input = '', env?: Record<string, string>): Promise<Output> {
	return new Promise((resolve, reject) => {
		const child = execFile(
			program,
			args,
			{ cwd, timeout: TIMEOUT_MS, maxBuffer: Infinity, windowsHide: true, env: { ...process.env, ...env } },
			(err, stdout, stderr) => (err ? reject(new Error(stderr.trim() || err.message)) : resolve({ stdout, stderr }))
		);
		// a program that quits before it reads all of its input
		child.stdin?.on('error', () => {});
		child.stdin?.end(input);
	});
}

async function withScratch<T>(work: (scratch: string) => Promise<T>): Promise<T> {
	const scratch = await mkdtemp(path.join(tmpdir(), 'texpile-convert-'));
	try {
		return await work(scratch);
	} finally {
		await rm(scratch, { recursive: true, force: true }).catch(() => {});
	}
}

async function pandocRead(args: string[], cwd: string, input?: string): Promise<PandocDocument> {
	return JSON.parse((await run('pandoc', [...args, '-t', 'json'], cwd, input)).stdout) as PandocDocument;
}

async function readLatex({ file, mainFile, to }: ConvertSource): Promise<SourceDocument> {
	const own = await readFile(file, 'utf8');
	const main = mainFile && mainFile !== file && /\.tex$/i.test(mainFile) && !isWholeDocument(own) ? mainFile : null;
	const mainText = main ? await readFile(main, 'utf8') : own;
	// TeX reads \input and pictures from the main file's folder
	const folder = path.dirname(main ?? file);
	// Typst sets the citations and the bibliography itself
	const args = ['-f', 'latex', ...(to === 'typ' ? [] : ['--citeproc'])];
	const { document, log } = await withScratch(async (scratch) => {
		const logFile = path.join(scratch, 'log.json');
		return {
			document: await pandocRead([...args, `--log=${logFile}`], folder, main ? chapterAsDocument(own, mainText) : own),
			log: JSON.parse(await readFile(logFile, 'utf8')) as { type: string; contents?: string }[]
		};
	});
	if (main) document.meta = {};
	if (to !== 'typ') numberFloats(document, numbersByChapter(mainText));
	return {
		document: to === 'typ' ? typstReferences(document) : nameReferences(document),
		leftOut: log.some(({ type, contents }) => type === 'SkippedContent' && /^\\(?:begin\{)?tikz/.test(contents ?? '')) ? 'TikZ' : undefined,
		folders: [folder, ...graphicsPaths(mainText).map((p) => path.resolve(folder, p)), path.dirname(file)],
		numbered: true,
		part: !!main
	};
}

/** from its first error on: before it come warnings for every rule HTML leaves out */
function typstErrors(e: unknown): Error {
	const text = e instanceof Error ? e.message : String(e);
	const at = text.search(/^error:/m);
	return new Error(at < 0 ? text : text.slice(at));
}

// pandoc's own Typst reader prints references as labels and stops at most packages, so Typst goes through its HTML
async function readTypst({ file, root }: ConvertSource): Promise<SourceDocument> {
	const tinymist = await resolveTinymist(app.getPath('userData'));
	if (!tinymist) throw new Error('tinymist was not found on PATH.');
	return withScratch(async (scratch) => {
		const html = path.join(scratch, 'document.html');
		// run from the root: tinymist 0.15 takes a root above its working folder for another folder
		const args = ['compile', '--root', root, '--format', 'html', file, html];
		const { stderr } = await run(tinymist.command, args, root, '', { TYPST_FEATURES: 'html' }).catch((e: unknown) => {
			throw typstErrors(e);
		});
		// Typst's HTML keeps h1 for the title
		const document = await pandocRead(['-f', 'html', '--shift-heading-level-by=-1', html], root);
		// it warns of every element HTML has no place for, with the package file that made it
		const leftOut = /[\\/]cetz[\\/]/.test(stderr) ? 'CeTZ' : undefined;
		return { document, folders: [path.dirname(file)], numbered: false, part: false, leftOut };
	});
}

async function readMarkdown({ file }: ConvertSource): Promise<SourceDocument> {
	const folder = path.dirname(file);
	const document = await pandocRead(['-f', 'gfm+yaml_metadata_block'], folder, await readFile(file, 'utf8'));
	return { document, folders: [folder], numbered: false, part: false };
}

/** is there a pandoc to run at all */
export async function pandocReady(): Promise<boolean> {
	await shellEnvReady();
	return findProgram('pandoc') !== null;
}

export async function readForConvert(windowId: number, source: ConvertSource): Promise<{ pictures: PictureToDraw[]; leftOut?: string }> {
	await shellEnvReady();
	const { file } = source;
	const read = await (/\.typ$/i.test(file) ? readTypst(source) : /\.tex$/i.test(file) ? readLatex(source) : readMarkdown(source));
	const { toDraw, images } = pointPictures(read.document, path.dirname(file), read.folders, TARGETS[source.to].draws);
	pending.set(windowId, { ...read, source, images });
	return { pictures: toDraw, leftOut: read.leftOut };
}

/** paper.docx, or paper1.docx beside a paper.docx, as the file tree names a new file */
function freeStem(folder: string, stem: string, extension: string, withPictures: boolean): string {
	function taken(name: string): boolean {
		return existsSync(path.join(folder, `${name}.${extension}`)) || (withPictures && existsSync(path.join(folder, `${name}-pictures`)));
	}
	if (!taken(stem)) return stem;
	let i = 1;
	while (taken(`${stem}${i}`)) i++;
	return `${stem}${i}`;
}

/** writes the document readForConvert read as a new file, and answers with its path */
export async function writeConverted(windowId: number, drawn: DrawnPicture[]): Promise<string> {
	const read = pending.get(windowId);
	if (!read) throw new Error('Nothing to convert');
	pending.delete(windowId);
	const { source, images } = read;
	const format = TARGETS[source.to];
	const folder = path.dirname(source.file);
	placeDrawn(images, drawn);
	const besidePictures = !format.embeds && holdsPictures(read.document);
	const stem = freeStem(folder, path.basename(source.file, path.extname(source.file)), source.to, besidePictures);
	const pictures = besidePictures ? takeOutPictures(read.document, `${stem}-pictures`) : [];
	const document = source.to === 'md' ? shapeForMarkdown(read.document) : read.document;
	const args = [...format.args, ...(read.numbered ? format.numbered : [])].filter(
		(arg) => !read.part || arg !== '--standalone' || format.embeds
	);
	const output = path.join(folder, `${stem}.${source.to}`);
	await withScratch(async (scratch) => {
		const written = path.join(scratch, `document.${source.to}`);
		await run('pandoc', ['-f', 'json', ...args, '-M', `pagetitle=${stem}`, '-o', written], folder, JSON.stringify(document));
		// EXCL: never over a file that is there
		await copyFile(written, output, constants.COPYFILE_EXCL);
	});
	if (pictures.length) {
		await mkdir(path.join(folder, `${stem}-pictures`));
		for (const { name, bytes } of pictures) await writeFile(path.join(folder, `${stem}-pictures`, name), bytes);
	}
	return output;
}
