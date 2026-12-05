// shell out to the synctex CLI rather than parse .synctex.gz ourselves; the fiddly coordinate
// math is its job, and it finds the .synctex(.gz) next to the PDF on its own
import { execFile } from 'node:child_process';
import { dirname, isAbsolute, normalize, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { shellEnvReady } from '../../shell/shellEnv';
import { dropShippedPages, parseRecords, pickForwardTarget, type SyncTarget } from './forwardRecords';

async function runSynctex(args: string[]): Promise<string> {
	await shellEnvReady();
	return new Promise((res, rej) => {
		execFile('synctex', args, { timeout: 10000, maxBuffer: 1 << 20 }, (err, stdout) => {
			// synctex exits non-zero on "no match" but still prints useful output; only reject on empty
			if (err && !stdout) rej(err);
			else res(stdout || '');
		});
	});
}

// synctex prints Key:Value records; edit's first one is its best match
function firstFields(out: string): Record<string, string> {
	const map: Record<string, string> = {};
	for (const line of out.split(/\r?\n/)) {
		const i = line.indexOf(':');
		if (i <= 0) continue;
		const k = line.slice(0, i).trim();
		if (!(k in map)) map[k] = line.slice(i + 1).trim();
	}
	return map;
}

// a line holding only the page break it happened at (a blank line, \paragraph) shows the next line with text
const LINES_TRIED = 6;

async function forwardTarget(pdf: string, tex: string, line: number, column: number): Promise<SyncTarget | null> {
	const text = (await readFile(tex, 'utf8').catch(() => '')).split(/\r?\n/)[line - 1] ?? '';
	const fraction = text.length ? column / text.length : 0;
	for (let at = line; at < line + LINES_TRIED; at++) {
		const records = dropShippedPages(parseRecords(await runSynctex(['view', '-i', `${at}:${column}:${tex}`, '-o', pdf])));
		if (records.length) return pickForwardTarget(records, at === line ? fraction : 0);
	}
	return null;
}

export type SynctexBody = {
	action?: string;
	pdf?: string;
	tex?: string;
	line?: number;
	column?: number;
	page?: number;
	x?: number;
	y?: number;
};

export async function synctex(body: SynctexBody): Promise<Record<string, unknown>> {
	const pdf = String(body?.pdf ?? '');
	if (!pdf) return { ok: false, error: 'Missing pdf path' };
	try {
		if (body.action === 'view') {
			const tex = String(body.tex ?? '');
			const line = Number(body.line ?? 0);
			const column = Number(body.column ?? 0);
			const target = await forwardTarget(pdf, tex, line, column);
			if (!target) return { ok: false, error: 'No SyncTeX match. Compile with -synctex=1 first.' };
			return { ok: true, page: target.page, h: target.h, v: target.v, width: target.W, height: target.H };
		}
		if (body.action === 'edit') {
			const page = Number(body.page ?? 1);
			const x = Number(body.x ?? 0);
			const y = Number(body.y ?? 0);
			const f = firstFields(await runSynctex(['edit', '-o', `${page}:${x}:${y}:${pdf}`]));
			if (!f.Input) return { ok: false, error: 'No SyncTeX match.' };
			// synctex's Input path often has a literal `/./` segment; unnormalized, the client treats it
			// as a different file and spuriously reloads. Relative inputs resolve against the PDF's dir,
			// then its parent for -output-directory layouts.
			let input = f.Input;
			if (isAbsolute(input)) {
				input = normalize(input);
			} else {
				const byPdf = resolve(dirname(pdf), input);
				input = existsSync(byPdf) ? byPdf : resolve(dirname(pdf), '..', input);
			}
			return { ok: true, input, line: Number(f.Line), column: Number(f.Column) };
		}
		return { ok: false, error: 'Unknown action' };
	} catch (e) {
		const code = (e as { code?: string })?.code;
		if (code === 'ENOENT') return { ok: false, error: 'synctex was not found on PATH. It ships with TeX distributions.' };
		return { ok: false, error: e instanceof Error ? e.message : String(e) };
	}
}
