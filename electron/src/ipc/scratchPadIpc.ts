// the scratch pad: one plain-text file under userData. Main holds the text and its version; a window's edits apply
// only to the version they were made on, and a window that was behind rebases its edits and sends them again
import { app, BrowserWindow, ipcMain } from 'electron';
import * as fs from 'node:fs';
import { join } from 'node:path';

export type ScratchPadEdit = { from: number; to: number; insert: string };
export type ScratchPadState = { text: string; version: number };

const SAVE_MS = 300;

let loaded: Promise<void> | null = null;
let text = '';
let version = 0;
let saveTimer: NodeJS.Timeout | null = null;

function scratchPadPath(): string {
	return join(app.getPath('userData'), 'scratchpad.txt');
}

function load(): Promise<void> {
	return (loaded ??= fs.promises
		.readFile(scratchPadPath(), 'utf8')
		.catch(() => '')
		.then((t) => void (text = t)));
}

function saveNow(): void {
	if (!saveTimer) return;
	clearTimeout(saveTimer);
	saveTimer = null;
	const path = scratchPadPath();
	try {
		fs.writeFileSync(`${path}.tmp`, text, 'utf8');
		fs.renameSync(`${path}.tmp`, path);
	} catch {
		// kept in memory; the next edit tries again
	}
}

function isEdit(e: unknown): e is ScratchPadEdit {
	const edit = e as ScratchPadEdit;
	return !!edit && Number.isInteger(edit.from) && Number.isInteger(edit.to) && typeof edit.insert === 'string';
}

function applyEdit({ from, to, insert }: ScratchPadEdit): void {
	const a = Math.max(0, Math.min(from, text.length));
	text = text.slice(0, a) + insert + text.slice(Math.max(a, Math.min(to, text.length)));
}

export function registerScratchPadIpc(): void {
	ipcMain.handle('scratchpad:read', async (): Promise<ScratchPadState> => {
		await load();
		return { text, version };
	});
	/** the new version, or null when `base` is behind and the window must rebase */
	ipcMain.handle('scratchpad:edit', async (e, base: unknown, edits: unknown): Promise<number | null> => {
		await load();
		if (base !== version || !Array.isArray(edits) || !edits.every(isEdit)) return null;
		edits.forEach(applyEdit);
		version++;
		for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== e.sender) w.webContents.send('scratchpad:changed', edits, version);
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(saveNow, SAVE_MS);
		return version;
	});
	app.on('will-quit', saveNow);
}
