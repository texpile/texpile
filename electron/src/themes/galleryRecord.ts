// What the gallery installed into the themes folder, kept in .gallery.json there: each theme's source (repo and folder)
// and the hash of every file as installed. A theme of the same name that the gallery did not put there is the writer's own.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';

const RECORD_FILE = '.gallery.json';

/** files: path -> git blob sha, as installed */
export type InstalledTheme = { source: string; files: Record<string, string> };
type GalleryRecord = Record<string, InstalledTheme>;
type RecordedFile = { path: string; sha: string };

/** installed: matches the gallery; changed: the author updated it; edited: changed on this computer since the install;
 *  taken: a theme of this name the gallery did not install */
export type GalleryThemeState = 'new' | 'installed' | 'changed' | 'edited' | 'taken';

export function gitBlobSha(bytes: Uint8Array): string {
	return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

export async function readRecord(dir: string): Promise<GalleryRecord> {
	try {
		const parsed = JSON.parse(await fs.promises.readFile(join(dir, RECORD_FILE), 'utf8')) as { themes?: GalleryRecord };
		return parsed?.themes && typeof parsed.themes === 'object' ? parsed.themes : {};
	} catch {
		return {};
	}
}

export async function recordTheme(dir: string, name: string, theme: InstalledTheme | null): Promise<void> {
	const themes = await readRecord(dir);
	if (theme) themes[name] = theme;
	else delete themes[name];
	await fs.promises.writeFile(join(dir, RECORD_FILE), JSON.stringify({ v: 1, themes }, null, '\t'));
}

async function onDisk(dir: string, files: RecordedFile[]): Promise<boolean> {
	for (const f of files) {
		const bytes = await fs.promises.readFile(join(dir, f.path)).catch(() => null);
		if (!bytes || gitBlobSha(bytes) !== f.sha) return false;
	}
	return true;
}

export async function themeState(
	dir: string,
	name: string,
	source: string,
	files: RecordedFile[],
	record: GalleryRecord
): Promise<GalleryThemeState> {
	if (!fs.existsSync(join(dir, `${name}.css`))) return 'new';
	const installed = record[name];
	if (!installed || installed.source !== source) return 'taken';
	if (await onDisk(dir, files)) return 'installed';
	const asInstalled = Object.entries(installed.files).map(([path, sha]) => ({ path, sha }));
	return (await onDisk(dir, asInstalled)) ? 'changed' : 'edited';
}
