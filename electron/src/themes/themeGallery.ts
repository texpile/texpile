// The shared themes at texpile.com/themes (listed in github.com/texpile/themes): the list, a screenshot, and
// installing one into the themes folder. Nothing here runs until the gallery is opened. A downloaded file is written
// only when its size and hash match the list, and only to the theme's own .css and folder.
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { dirname, join } from 'node:path';
import { gitBlobSha, readRecord, recordTheme, themeState, type GalleryThemeState } from './galleryRecord';

// tests point it at a local copy of the gallery
const GALLERY_URL = process.env.TEXPILE_THEME_GALLERY ?? 'https://texpile.com/themes/';
const TIMEOUT_MS = 20_000;
const INDEX_FRESH_MS = 15 * 60 * 1000;
const MAX_THEME_BYTES = 2 * 1024 * 1024;
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
const ASSET = /\.(woff2|woff|ttf|otf|png|jpe?g|webp|gif|svg)$/i;
const GIT_SHA = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

/** sha: the git blob hash GitHub reports for the file */
export type GalleryFile = { path: string; size: number; sha: string };
/** source: the repo and folder the theme comes from, `owner/repo/folder`; shots: how many screenshots, 1 to 3 */
export type GalleryEntry = {
	name: string;
	label: string;
	author: string;
	description: string;
	source: string;
	shots: number;
	files: GalleryFile[];
};
export type { GalleryThemeState };
export type GalleryTheme = Omit<GalleryEntry, 'files'> & { state: GalleryThemeState };
export type GalleryList = { ok: true; themes: GalleryTheme[] } | { ok: false; reason: 'offline' | 'failed'; error?: string };
export type GalleryShot = { ok: true; bytes: Uint8Array; type: string } | { ok: false };

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function text(value: unknown, max: number): string | null {
	return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;
}

function fileOf(name: string, value: unknown): GalleryFile | null {
	const f = value as Record<string, unknown> | null;
	if (!f || typeof f.path !== 'string' || typeof f.size !== 'number' || typeof f.sha !== 'string') return null;
	if (!Number.isInteger(f.size) || f.size < 0 || f.size > MAX_THEME_BYTES || !GIT_SHA.test(f.sha)) return null;
	const [head, ...rest] = f.path.split('/');
	const ok = f.path === `${name}.css` || (head === name && rest.length > 0 && rest.every((s) => SEGMENT.test(s)) && ASSET.test(f.path));
	return ok ? { path: f.path, size: f.size, sha: f.sha } : null;
}

/** an index entry as texpile.com/themes serves it, or null when anything in it is off */
export function galleryEntry(value: unknown): GalleryEntry | null {
	const e = value as Record<string, unknown> | null;
	if (!e || typeof e.name !== 'string' || !NAME.test(e.name) || e.name.length > 40 || !Array.isArray(e.files)) return null;
	const name = e.name;
	const label = text(e.label, 40);
	const author = text(e.author, 39);
	const description = text(e.description, 140);
	const files = e.files.map((f) => fileOf(name, f));
	if (!label || !author || !description || files.some((f) => !f)) return null;
	const valid = files as GalleryFile[];
	if (!valid.some((f) => f.path === `${name}.css`) || valid.reduce((sum, f) => sum + f.size, 0) > MAX_THEME_BYTES) return null;
	if (typeof e.repo !== 'string' || !REPO.test(e.repo)) return null;
	if (e.path !== undefined && (typeof e.path !== 'string' || e.path.split('/').includes('..'))) return null;
	const source = [e.repo, e.path].filter(Boolean).join('/');
	const shots = Number.isInteger(e.shots) && (e.shots as number) >= 1 && (e.shots as number) <= 3 ? (e.shots as number) : 1;
	return { name, label, author, description, source, shots, files: valid };
}

let cached: { at: number; entries: GalleryEntry[] } | null = null;

async function fetchEntries(fetch: Fetch, userAgent: string): Promise<GalleryEntry[]> {
	if (cached && Date.now() - cached.at < INDEX_FRESH_MS) return cached.entries;
	const res = await fetch(`${GALLERY_URL}index.json`, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const index = (await res.json()) as { themes?: unknown };
	const entries = (Array.isArray(index?.themes) ? index.themes : []).map(galleryEntry).filter((e): e is GalleryEntry => !!e);
	cached = { at: Date.now(), entries };
	return entries;
}

export async function listGallery(fetch: Fetch, userAgent: string, dir: string): Promise<GalleryList> {
	let entries: GalleryEntry[];
	try {
		entries = await fetchEntries(fetch, userAgent);
	} catch (e) {
		const offline = e instanceof TypeError || (e instanceof Error && e.name === 'TimeoutError');
		return { ok: false, reason: offline ? 'offline' : 'failed', error: e instanceof Error ? e.message : String(e) };
	}
	const record = await readRecord(dir);
	const themes = await Promise.all(
		entries.map(async ({ files, ...rest }) => ({ ...rest, state: await themeState(dir, rest.name, rest.source, files, record) }))
	);
	return { ok: true, themes };
}

/** the page cannot load it itself, its CSP allows no remote images */
export async function fetchGalleryShot(fetch: Fetch, userAgent: string, name: unknown, n: unknown): Promise<GalleryShot> {
	if (typeof name !== 'string' || !NAME.test(name) || (n !== 1 && n !== 2 && n !== 3)) return { ok: false };
	try {
		const res = await fetch(`${GALLERY_URL}shots/${name}/${n}.png`, {
			headers: { 'User-Agent': userAgent },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
		const type = res.headers.get('content-type') ?? '';
		if (!res.ok || !type.startsWith('image/')) return { ok: false };
		return { ok: true, bytes: new Uint8Array(await res.arrayBuffer()), type };
	} catch {
		return { ok: false };
	}
}

async function download(fetch: Fetch, userAgent: string, name: string, f: GalleryFile): Promise<Uint8Array> {
	const url = `${GALLERY_URL}files/${name}/${f.path.split('/').map(encodeURIComponent).join('/')}`;
	const res = await fetch(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	if (bytes.length !== f.size || gitBlobSha(bytes) !== f.sha) throw new Error(`${f.path} does not match the gallery.`);
	return bytes;
}

/** only a theme the gallery installed; one of the same name the writer made stays */
export async function removeTheme(dir: string, name: unknown): Promise<void> {
	if (typeof name !== 'string' || !NAME.test(name) || !(await readRecord(dir))[name]) throw new Error('Unknown theme.');
	await fs.promises.rm(join(dir, `${name}.css`), { force: true });
	await fs.promises.rm(join(dir, name), { recursive: true, force: true });
	await recordTheme(dir, name, null);
}

/** the theme's folder goes in before its .css, so the reload the .css sets off finds every file */
export async function installTheme(fetch: Fetch, userAgent: string, dir: string, name: unknown): Promise<void> {
	const entry = (await fetchEntries(fetch, userAgent)).find((e) => e.name === name);
	if (!entry) throw new Error('The gallery has no such theme.');
	if ((await themeState(dir, entry.name, entry.source, entry.files, await readRecord(dir))) === 'taken')
		throw new Error(`A theme named ${entry.name} is already in the themes folder.`);
	const bytes = await Promise.all(entry.files.map((f) => download(fetch, userAgent, entry.name, f)));
	const staging = join(dir, `.install-${randomUUID()}`);
	try {
		for (const [i, f] of entry.files.entries()) {
			await fs.promises.mkdir(dirname(join(staging, f.path)), { recursive: true });
			await fs.promises.writeFile(join(staging, f.path), bytes[i]);
		}
		await fs.promises.rm(join(dir, entry.name), { recursive: true, force: true });
		if (entry.files.some((f) => f.path !== `${entry.name}.css`)) await fs.promises.rename(join(staging, entry.name), join(dir, entry.name));
		await fs.promises.rename(join(staging, `${entry.name}.css`), join(dir, `${entry.name}.css`));
		await recordTheme(dir, entry.name, { source: entry.source, files: Object.fromEntries(entry.files.map((f) => [f.path, f.sha])) });
	} finally {
		await fs.promises.rm(staging, { recursive: true, force: true });
	}
}

/** forget the cached list; for tests */
export function clearGalleryCache(): void {
	cached = null;
}
