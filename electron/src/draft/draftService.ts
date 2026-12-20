// Runs ONE full engine compile of the user's main file and returns its pages. Every pass is an engine from the pool
// (page-extract and teleport set up through the job string; the source is never touched), the bibliography cycles
// between passes (draftBib), and the last pass's points become the index edits teleport from.
import * as path from 'node:path';
import * as fs from 'node:fs';
import * as crypto from 'node:crypto';
import { seedBbl, auxCycle } from './draftBib';
import { OUT } from './compileJob';
import { terminalNotes } from './terminalNotes';
import {
	claimProducts,
	collectSeeds,
	endedOpen,
	promote,
	promoteLog,
	publishView,
	readPage,
	type DraftPage,
	type ReadBackFiles
} from './draftProducts';
import { takeEngine, diskPreamble, stampOf, stopPool } from './teleport/enginePool';
import { PointIndex, readIndexFile } from './teleport/pointIndex';
import { adoptIndex, keepsIndex, liveMark, livePassed, stopCount, sweepLive } from './teleport/teleportService';
import { holdSweep } from './teleport/sweepHold';
import type { DraftEngine } from './teleport/draftEngine';
import { shellEnvReady } from '../shell/shellEnv';
import { findProgram } from '../shell/findProgram';
import { normRoot } from '../windows/normRoot';
import { missingTexFile } from '../texlive/texlivePackages';
import { openEnvironment, type OpenEnvironment } from './openEnvironment';

export type DraftResult =
	| {
			ok: true;
			ms: number;
			count: number;
			passes: number;
			paperW: number;
			paperH: number;
			// the files whose paragraphs were stamped, in id order: a line record's "sf" is a 1-based index into this
			srcFiles: string[];
			// the line \begin{document} executed at (in the main file), from the hook itself
			bodyLine?: number;
			marginX: number;
			marginY: number;
			pages: DraftPage[];
	  }
	/** error 'engine-missing' names the program in `tool`; 'latex-too-old' the format's LaTeX version in `found`; 'file-missing' the package file in `file`; 'no-pages' is a run TeX's own errors ended; 'unfinished' one that ended inside a box, with the environment LaTeX names in `open` */
	| {
			ok: false;
			error: string;
			ms: number;
			log?: string;
			superseded?: true;
			tool?: string;
			found?: string;
			file?: string;
			open?: OpenEnvironment;
	  };

// rest: the pass the window asks for by itself once typing stops, which a preview that went on can do without
/** where a compile is: the engine starting, a pass typesetting or the bibliography being built, and what TeX names */
export type DraftProgress = { step: 'engine' | 'typeset' | 'bibliography'; pass: number } | { notes: string[] };

type DraftBody = {
	root: string;
	mainFile: string;
	engineDir: string;
	engine?: string;
	readBack: ReadBackFiles;
	rest?: boolean;
	progress?: (at: DraftProgress) => void;
};

// a newer compile of the same root kills this one's engine, so a slow pass never holds the preview
type CompileRun = { gen: number; engine: DraftEngine | null };
const compileRuns = new Map<string, CompileRun>();
function runFor(root: string): CompileRun {
	const key = normRoot(root);
	let r = compileRuns.get(key);
	if (!r) {
		r = { gen: 0, engine: null };
		compileRuns.set(key, r);
	}
	return r;
}

// TeX places the shipped page's reference point 1in (72.27pt) from the paper's top-left by default
const ONE_INCH_PT = 72.27;
const PASS_TIMEOUT_MS = 120000;

// what a compile leaves behind: the last pass's engine, whose folder only an adopted index reads
type CompileOwned = { last: DraftEngine | null; release: () => void };

export async function compileDraft(body: DraftBody): Promise<DraftResult> {
	const owned: CompileOwned = { last: null, release: holdSweep(body.root) };
	const stops = stopCount(body.root);
	try {
		return await compilePasses(body, owned, stops);
	} finally {
		owned.release();
		owned.last?.remove();
		sweepLive(body.root);
		// the preview stopped while this ran: what its passes warmed goes too
		if (stopCount(body.root) !== stops) stopPool(body.root);
	}
}

async function compilePasses(body: DraftBody, owned: CompileOwned, stops: number): Promise<DraftResult> {
	await shellEnvReady();
	const { root } = body;
	const mainRel = body.mainFile.replace(/\\/g, '/');
	const engineDir = body.engineDir.replace(/\\/g, '/');
	const engine = body.engine || 'lualatex';
	if (!findProgram(engine)) return { ok: false, error: 'engine-missing', tool: engine, ms: 0 };
	const outAbs = path.join(root, OUT);
	const run = runFor(root);
	const gen = ++run.gen;
	const stood = liveMark(root);
	run.engine?.remove();
	run.engine = null;
	function superseded(): boolean {
		return gen !== run.gen || stopCount(root) !== stops;
	}
	fs.mkdirSync(outAbs, { recursive: true });
	// users' projects are usually git repositories, and the preview's artifacts must never be staged in them
	const gi = path.join(outAbs, '.gitignore');
	if (!fs.existsSync(gi)) fs.writeFileSync(gi, '*\n');

	let last: { engine: DraftEngine; seedDir: string; preFiles: string[]; preStamp: string } | null = null;
	let oldLatex: string | null = null;
	let unfinished = false;
	let passes = 0;
	// the engine's own files and the preview's folder are Texpile's, and their names say nothing to a writer
	function ownFile(file: string): boolean {
		const at = file.replace(/\\/g, '/');
		return !at.startsWith(engineDir) && !at.includes(`${OUT}/`);
	}
	async function enginePass(): Promise<void> {
		if (superseded()) return;
		const pass = ++passes;
		body.progress?.({ step: 'engine', pass });
		const seedDir = collectSeeds(root, outAbs, body.readBack);
		const preamble = diskPreamble(root, mainRel) ?? '';
		const eng = await takeEngine({ root, mainRel, engineDir, engine, seedDir, preamble, preStamp: null }, true);
		if (superseded()) {
			eng.remove();
			return;
		}
		run.engine = eng;
		eng.said = (line) => {
			const notes = terminalNotes(line, ownFile);
			if (notes.length) body.progress?.({ notes });
		};
		const timer = setTimeout(() => eng.kill(), PASS_TIMEOUT_MS);
		const preFiles = await eng.ready;
		if (!preFiles && eng.oldLatex) oldLatex = eng.oldLatex;
		const preStamp = preFiles ? stampOf(root, preFiles) : '';
		body.progress?.({ step: 'typeset', pass });
		await eng.go();
		eng.said = null;
		clearTimeout(timer);
		if (run.engine === eng) run.engine = null;
		if (superseded()) {
			eng.remove();
			return;
		}
		// a float left open took the tail of the document: what the last whole pass left stands, numbers and all
		if (endedOpen(eng.abs)) {
			promoteLog(eng.abs, outAbs);
			eng.remove();
			unfinished = true;
			return;
		}
		promote(eng.abs, outAbs, root, body.readBack);
		last?.engine.remove();
		last = preFiles ? { engine: eng, seedDir, preFiles, preStamp } : null;
		// eslint-disable-next-line no-param-reassign -- the caller removes what the passes left
		owned.last = last?.engine ?? null;
		if (!preFiles) eng.remove();
	}

	// the pass products a rerun would read differently: cross-refs and the contents listings
	const REF_FILES = body.readBack.byTex.map((ext) => `draft.${ext}`);
	function refState(): string {
		return REF_FILES.map((f) => {
			try {
				return crypto
					.createHash('sha1')
					.update(fs.readFileSync(path.join(outAbs, f)))
					.digest('hex');
			} catch {
				return '';
			}
		}).join(' ');
	}
	const t0 = Date.now();
	claimProducts(outAbs, root, mainRel);
	const auxExisted = fs.existsSync(path.join(outAbs, 'draft.aux'));
	const refsBefore = refState();
	seedBbl(root, outAbs, body.mainFile);
	await enginePass();
	if (oldLatex) return { ok: false, error: 'latex-too-old', found: oldLatex, ms: Date.now() - t0 };
	// a changed .bbl needs up to two extra passes (bbl read, \bibcite written, \cite resolved); a first compile one
	const bblChanged =
		superseded() || unfinished
			? false
			: await auxCycle(root, outAbs, body.mainFile, () => body.progress?.({ step: 'bibliography', pass: passes }));
	const extra = bblChanged ? 2 : !auxExisted ? 1 : 0;
	for (let i = 0; i < extra && !superseded() && !unfinished; i++) await enginePass();
	// the engine announced a rerun and the files it reads did change: one bounded pass more
	if (!superseded() && !unfinished) {
		let log = '';
		try {
			log = fs.readFileSync(path.join(outAbs, 'draft.log'), 'utf8');
		} catch {
			// no log, no signal
		}
		const complained = /No file draft\.(toc|lof|lot)\.|Label\(s\) may have changed|There were undefined references/.test(log);
		if (complained && refState() !== refsBefore) await enginePass();
	}
	if (superseded()) return { ok: false, error: 'superseded', ms: Date.now() - t0, superseded: true };
	const ms = Date.now() - t0;
	if (unfinished) {
		let log = '';
		try {
			log = fs.readFileSync(path.join(outAbs, 'draft.log'), 'utf8');
		} catch {
			/* no log, no name */
		}
		const open = openEnvironment(log);
		return { ok: false, error: 'unfinished', ms, ...(open ? { open } : {}) };
	}

	const manifestPath = path.join(outAbs, 'pages.json');
	if (!fs.existsSync(manifestPath)) {
		let full = '';
		try {
			full = fs.readFileSync(path.join(outAbs, 'draft.log'), 'utf8');
		} catch {
			/* no log */
		}
		const file = missingTexFile(full);
		if (file) return { ok: false, error: 'file-missing', file, ms };
		const log = full
			.split('\n')
			.filter((l) => /^!|error/i.test(l))
			.slice(-12)
			.join('\n');
		// the engine was found and ran: what stopped it is in the log, which Problems reads
		return { ok: false, error: 'no-pages', ms, log };
	}

	let manifest: {
		count: number;
		paperW?: number;
		paperH?: number;
		hOffset?: number;
		vOffset?: number;
		srcFiles?: string[];
		bodyLine?: number;
		pages: { n: number; w: number; h: number; unc?: string }[];
	};
	try {
		manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
	} catch (e) {
		return { ok: false, error: 'Draft manifest unreadable: ' + (e instanceof Error ? e.message : String(e)), ms };
	}

	const done = last as { engine: DraftEngine; seedDir: string; preFiles: string[]; preStamp: string } | null;
	if (done) {
		const index = new PointIndex(
			readIndexFile(path.join(done.engine.abs, 'tele', 'index.jsonl')),
			mainRel,
			manifest.bodyLine ?? 0,
			done.preFiles,
			done.preStamp,
			done.seedDir
		);
		index.adoptBasis(path.join(done.engine.abs, 'tele', 'src'));
		index.fontList = `${done.engine.rel}/tele/fonts.lua`;
		index.imageList = `${done.engine.rel}/tele/images.lua`;
		// a pass over the text, seeds and images the live preview already stands on changes nothing a teleport reads
		const at = { root, mainRel, engineDir, index };
		// typing went on while a rest pass ran: its pages are of older text, and the next rest compiles again
		if (body.rest && !keepsIndex(at) && livePassed(at, stood)) return { ok: false, error: 'superseded', ms, superseded: true };
		if (!keepsIndex(at)) {
			// eslint-disable-next-line no-param-reassign -- the index reads this folder now
			owned.last = null;
			owned.release();
			adoptIndex({ root, mainRel, engineDir, index, count: manifest.count, srcFiles: manifest.srcFiles ?? [] });
		}
	}

	const pages: DraftPage[] = [];
	for (let n = 1; n <= manifest.count; n++) {
		const meta = manifest.pages[n - 1] || { n, w: 0, h: 0 };
		pages.push(await readPage(outAbs, root, n, meta.w, meta.h, meta.unc));
	}
	// some classes never set the page dimension registers: the paper is then the widest shipped box plus the margins
	const maxPageW = manifest.pages.length ? Math.max(...manifest.pages.map((p) => p.w || 0)) : 0;
	const maxPageH = manifest.pages.length ? Math.max(...manifest.pages.map((p) => p.h || 0)) : 0;
	if (superseded()) return { ok: false, error: 'superseded', ms, superseded: true };
	publishView(outAbs);
	return {
		ok: true,
		ms,
		passes,
		count: manifest.count,
		paperW: manifest.paperW || (maxPageW ? maxPageW + 2 * ONE_INCH_PT : 0),
		paperH: manifest.paperH || (maxPageH ? maxPageH + 2 * ONE_INCH_PT : 0),
		srcFiles: manifest.srcFiles ?? [],
		bodyLine: manifest.bodyLine,
		// TeX's 1in reference point, moved by the document's own \hoffset/\voffset
		marginX: ONE_INCH_PT + (manifest.hOffset || 0),
		marginY: ONE_INCH_PT + (manifest.vOffset || 0),
		pages
	};
}
