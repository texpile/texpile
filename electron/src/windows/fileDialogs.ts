import {
	dialog,
	type BrowserWindow,
	type OpenDialogOptions,
	type OpenDialogReturnValue,
	type SaveDialogOptions,
	type SaveDialogReturnValue
} from 'electron';
import { showWindowsFileDialog, windowsDialogKind } from './windowsFileDialog';

// one file dialog per window, as Chromium keeps it: Windows is slow to make one modal, so a double click opened two
const open = new WeakSet<BrowserWindow>();

async function oncePerWindow<T>(win: BrowserWindow | undefined, cancelled: T, show: () => Promise<T>): Promise<T> {
	if (!win) return show();
	if (open.has(win)) return cancelled;
	open.add(win);
	try {
		return await show();
	} finally {
		open.delete(win);
	}
}

export function showOpenDialogFor(win: BrowserWindow | undefined, options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
	return oncePerWindow(win, { canceled: true, filePaths: [] }, async () => {
		if (process.platform !== 'win32') return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options);
		const paths = await showWindowsFileDialog(win, windowsDialogKind(options.properties), options);
		return { canceled: !paths?.length, filePaths: paths ?? [] };
	});
}

export function showSaveDialogFor(win: BrowserWindow | undefined, options: SaveDialogOptions): Promise<SaveDialogReturnValue> {
	return oncePerWindow(win, { canceled: true, filePath: '' }, async () => {
		if (process.platform !== 'win32') return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options);
		const paths = await showWindowsFileDialog(win, 'save', options);
		return { canceled: !paths?.length, filePath: paths?.[0] ?? '' };
	});
}
