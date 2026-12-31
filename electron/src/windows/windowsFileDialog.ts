import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { app, dialog, type BrowserWindow, type OpenDialogOptions, type SaveDialogOptions } from 'electron';

// Windows file dialogs run in a helper process (electron/dialog/FileDialog.cs), as Chrome runs them: a shell
// menu add-on that hangs in the dialog then hangs the helper instead of the app
export type WindowsDialogKind = 'folder' | 'folders' | 'file' | 'save';

export function windowsDialogKind(properties: OpenDialogOptions['properties'] = []): WindowsDialogKind {
	if (properties.includes('openDirectory')) return properties.includes('multiSelections') ? 'folders' : 'folder';
	return 'file';
}

// compiled by scripts/build-electron.mjs, outside the asar so it can run
function fileDialogExe(): string {
	const dir = app.isPackaged ? path.join(process.resourcesPath, 'dialog') : path.join(__dirname, '..', 'dialog-bin');
	return path.join(dir, 'FileDialog.exe');
}

function requestLine(text: string | undefined): string {
	return (text ?? '').replace(/[\r\n|]/g, ' ');
}

/** the request lines FileDialog.exe reads */
function windowsDialogRequest(
	kind: WindowsDialogKind,
	owner: string,
	options: Pick<SaveDialogOptions, 'title' | 'defaultPath' | 'filters'>
): string {
	const filters = (options.filters ?? []).map((f) => `${requestLine(f.name)}|${f.extensions.map((e) => requestLine(e)).join(';')}`);
	return [kind, owner, requestLine(options.title), requestLine(options.defaultPath), ...filters].join('\n') + '\n';
}

function ownerHandle(win: BrowserWindow | undefined): string {
	if (!win || win.isDestroyed()) return '0';
	const handle = win.getNativeWindowHandle();
	return (handle.length >= 8 ? handle.readBigUInt64LE(0) : BigInt(handle.readUInt32LE(0))).toString();
}

function reportDialogFailure(win: BrowserWindow | undefined, detail: string): void {
	const options = { type: 'error' as const, message: 'Texpile could not open the file dialog.', detail };
	void (win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
}

/** the chosen paths, or null when cancelled or the dialog could not open */
export function showWindowsFileDialog(
	win: BrowserWindow | undefined,
	kind: WindowsDialogKind,
	options: Pick<SaveDialogOptions, 'title' | 'defaultPath' | 'filters'>
): Promise<string[] | null> {
	return new Promise((resolve) => {
		const child = spawn(fileDialogExe(), [], { windowsHide: true });
		const out: Buffer[] = [];
		const err: Buffer[] = [];
		child.stdout.on('data', (b: Buffer) => out.push(b));
		child.stderr.on('data', (b: Buffer) => err.push(b));
		child.on('error', (e) => {
			reportDialogFailure(win, e.message);
			resolve(null);
		});
		child.on('close', (code) => {
			if (code === 0) return resolve(Buffer.concat(out).toString('utf8').split(/\r?\n/).filter(Boolean));
			if (code === 2) {
				reportDialogFailure(win, Buffer.concat(err).toString('utf8').trim());
				return resolve(null);
			}
			// a helper closed from Windows' not responding prompt leaves its owner disabled
			if (code !== 1 && win && !win.isDestroyed()) {
				win.setEnabled(false);
				win.setEnabled(true);
			}
			resolve(null);
		});
		child.stdin.on('error', () => {}); // a helper that never started; 'error' above reports it
		child.stdin.end(windowsDialogRequest(kind, ownerHandle(win), options));
	});
}
