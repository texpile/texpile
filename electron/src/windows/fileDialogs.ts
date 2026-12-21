import {
	dialog,
	type BrowserWindow,
	type OpenDialogOptions,
	type OpenDialogReturnValue,
	type SaveDialogOptions,
	type SaveDialogReturnValue
} from 'electron';

// one file dialog per window, as Chromium keeps it: Windows is slow to make one modal, and a second one hangs the window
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
	return oncePerWindow(win, { canceled: true, filePaths: [] }, () =>
		win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
	);
}

export function showSaveDialogFor(win: BrowserWindow | undefined, options: SaveDialogOptions): Promise<SaveDialogReturnValue> {
	return oncePerWindow(win, { canceled: true, filePath: '' }, () =>
		win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)
	);
}
