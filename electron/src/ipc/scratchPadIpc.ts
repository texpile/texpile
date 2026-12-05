// the scratch pad: one plain-text file under userData, the same in every window and folder
import { app, BrowserWindow, ipcMain } from 'electron';
import * as fs from 'node:fs';
import { join } from 'node:path';

function scratchPadPath(): string {
	return join(app.getPath('userData'), 'scratchpad.txt');
}

let writing: Promise<void> = Promise.resolve();

async function writeScratchPad(text: string): Promise<void> {
	const path = scratchPadPath();
	await fs.promises.writeFile(`${path}.tmp`, text, 'utf8');
	await fs.promises.rename(`${path}.tmp`, path);
}

export function registerScratchPadIpc(): void {
	ipcMain.handle('scratchpad:read', () => fs.promises.readFile(scratchPadPath(), 'utf8').catch(() => ''));
	ipcMain.handle('scratchpad:write', (e, text: unknown) => {
		if (typeof text !== 'string') return;
		writing = writing.then(() => writeScratchPad(text)).catch(() => {});
		for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== e.sender) w.webContents.send('scratchpad:changed', text);
		return writing;
	});
}
