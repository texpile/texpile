// What a draft engine reads and writes besides the source: the seed files it reads at \begin{document}, the products
// a compile promotes to _draft, and the page records the renderer draws.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { resolveType1Line } from '../fontT1Map';
import { allowPreviewFile } from './previewFiles';

// the products the engine READS by \jobname, from the renderer's package data: byTex are written by the engine itself
// (aux, toc, the float lists), byTools by another program (bbl, ind), which draftBib keeps in _draft
export type ReadBackFiles = { byTex: string[]; byTools: string[] };

/** the PDF page in TeX pt, before `rotate` turns it clockwise for the reader (pdflscape's 90) */
export type PageSize = { w: number; h: number; rotate: number };
export type DraftPage = PageSize & { n: number; unc?: string; records: string };

/** an \include's chapter .aux lives in the folder mirroring the chapter's */
function auxUnder(dirAbs: string, root: string, rel = ''): string[] {
	const out: string[] = [];
	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(path.join(dirAbs, rel), { withFileTypes: true });
	} catch {
		return out;
	}
	for (const e of entries) {
		const r = rel ? `${rel}/${e.name}` : e.name;
		if (e.isDirectory()) {
			if (fs.existsSync(path.join(root, r))) out.push(...auxUnder(dirAbs, root, r));
		} else if (rel && e.name.endsWith('.aux')) out.push(r);
	}
	return out;
}

/** the seed files as _draft holds them now, kept in a folder named for their content */
export function collectSeeds(root: string, outAbs: string, readBack: ReadBackFiles): string {
	const files = [...readBack.byTex, ...readBack.byTools].map((ext) => `draft.${ext}`).filter((f) => fs.existsSync(path.join(outAbs, f)));
	files.push(...auxUnder(outAbs, root));
	files.sort();
	const hash = crypto.createHash('sha1');
	for (const f of files)
		hash
			.update(f)
			.update('\0')
			.update(fs.readFileSync(path.join(outAbs, f)))
			.update('\0');
	const dir = path.join(outAbs, 'seeds', hash.digest('hex').slice(0, 16));
	const whole = path.join(dir, '.whole');
	if (!fs.existsSync(whole)) {
		for (const f of files) {
			fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
			fs.copyFileSync(path.join(outAbs, f), path.join(dir, f));
		}
		fs.mkdirSync(dir, { recursive: true });
		fs.writeFileSync(whole, '');
	}
	return dir;
}

// the pages on screen read these, so they wait in LAST_PASS until a compile's pages land
const VIEW_FILES = ['draft.pdf', 'draft.synctex.gz'];
const LAST_PASS = 'last-pass';

// OneDrive and virus scanners hold a fresh file open for a moment: a locked file costs that one product, not the compile
function copyQuietly(from: string, to: string): void {
	try {
		fs.copyFileSync(from, to);
	} catch {
		/* locked */
	}
}

function removeQuietly(file: string): void {
	try {
		fs.rmSync(file, { force: true });
	} catch {
		/* locked */
	}
}

const MAIN_STAMP = 'main.txt';

/** _draft's products are one main file's: another main starts without them, or it reads the last one's aux */
export function claimProducts(outAbs: string, root: string, mainRel: string): void {
	const stamp = path.join(outAbs, MAIN_STAMP);
	let was = '';
	try {
		was = fs.readFileSync(stamp, 'utf8');
	} catch {
		/* first compile, or one from before the stamp */
	}
	if (was === mainRel) return;
	for (const f of fs.readdirSync(outAbs)) if (f.startsWith('draft.') && !VIEW_FILES.includes(f)) removeQuietly(path.join(outAbs, f));
	for (const r of auxUnder(outAbs, root)) removeQuietly(path.join(outAbs, r));
	fs.writeFileSync(stamp, mainRel);
}

/** a finished pass's products become _draft's: the log, aux files and the page records; the PDF and synctex wait in LAST_PASS */
export function promote(engineAbs: string, outAbs: string, root: string, readBack: ReadBackFiles): void {
	for (const f of fs.readdirSync(outAbs)) if (/^page-\d+\.jsonl$/.test(f) || f === 'pages.json') removeQuietly(path.join(outAbs, f));
	const held = path.join(outAbs, LAST_PASS);
	fs.mkdirSync(held, { recursive: true });
	const made = fs.readdirSync(engineAbs);
	for (const f of VIEW_FILES) if (!made.includes(f)) removeQuietly(path.join(held, f));
	const appOwned = new Set(readBack.byTools.map((ext) => `draft.${ext}`));
	for (const f of made) {
		if (appOwned.has(f)) continue;
		if (f.startsWith('draft.') || /^page-\d+\.jsonl$/.test(f) || f === 'pages.json')
			copyQuietly(path.join(engineAbs, f), path.join(VIEW_FILES.includes(f) ? held : outAbs, f));
	}
	for (const r of auxUnder(engineAbs, root)) {
		fs.mkdirSync(path.dirname(path.join(outAbs, r)), { recursive: true });
		copyQuietly(path.join(engineAbs, r), path.join(outAbs, r));
	}
}

/** the pass ended inside a box or math: the tail of its document reached no page (page-extract's `open`) */
export function endedOpen(engineAbs: string): boolean {
	try {
		return JSON.parse(fs.readFileSync(path.join(engineAbs, 'pages.json'), 'utf8')).open === true;
	} catch {
		return false;
	}
}

/** an unfinished pass leaves _draft as the last whole one made it, but for the log that names what it stopped in */
export function promoteLog(engineAbs: string, outAbs: string): void {
	try {
		fs.copyFileSync(path.join(engineAbs, 'draft.log'), path.join(outAbs, 'draft.log'));
	} catch {
		/* Problems then lists the pass before */
	}
}

/** the last pass's PDF and synctex replace the ones the screen reads */
export function publishView(outAbs: string): void {
	for (const f of VIEW_FILES) {
		const from = path.join(outAbs, LAST_PASS, f);
		if (fs.existsSync(from)) copyQuietly(from, path.join(outAbs, f));
		else removeQuietly(path.join(outAbs, f));
	}
}

/** a compile's page, from the records file the engine wrote */
export function readPage(dirAbs: string, root: string, n: number, size: PageSize, unc?: string): Promise<DraftPage> {
	let records = '';
	try {
		records = fs.readFileSync(path.join(dirAbs, `page-${String(n).padStart(3, '0')}.jsonl`), 'utf8');
	} catch {
		/* a page the engine could not write draws empty */
	}
	return pageOfRecords(records, root, n, size, unc);
}

/** a page's records with each image's file made absolute and each Type1 font's sources found */
export async function pageOfRecords(written: string, root: string, n: number, size: PageSize, unc?: string): Promise<DraftPage> {
	let records = written;
	if (records.includes('"t":"image"') || records.includes('"t":"font"')) {
		const lines = records.split('\n');
		await Promise.all(
			lines.map(async (ln, i) => {
				if (ln.startsWith('{"t":"font"')) lines[i] = await resolveType1Line(ln);
				else if (ln.startsWith('{"t":"image"') && ln.includes('"file"')) {
					const r = JSON.parse(ln);
					r.file = (path.isAbsolute(r.file) ? r.file : path.join(root, r.file)).replace(/\\/g, '/');
					allowPreviewFile(r.file);
					lines[i] = JSON.stringify(r);
				}
			})
		);
		records = lines.join('\n');
	}
	return { n, ...size, ...(unc ? { unc } : {}), records };
}
