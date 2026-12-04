import { screen, type BrowserWindow, type Rectangle } from 'electron';
import { readSettings, writeSettings } from '../appSettings';

type SavedWindowBounds = Rectangle & { maximized: boolean };

const DEFAULT_SIZE = { width: 1280, height: 860 };

function readSavedBounds(): SavedWindowBounds | null {
	const b = readSettings().windowBounds as Partial<SavedWindowBounds> | undefined;
	if (!b || ![b.x, b.y, b.width, b.height].every((n) => Number.isFinite(n))) return null;
	return b as SavedWindowBounds;
}

// a display unplugged since the last run leaves the saved spot off screen; then only the size comes back
function onSomeDisplay(r: Rectangle): boolean {
	return screen.getAllDisplays().some(({ workArea: a }) => {
		const w = Math.min(r.x + r.width, a.x + a.width) - Math.max(r.x, a.x);
		const h = Math.min(r.y + r.height, a.y + a.height) - Math.max(r.y, a.y);
		return w >= 100 && h >= 50;
	});
}

export function initialWindowBounds(): Partial<Rectangle> {
	const saved = readSavedBounds();
	if (!saved) return DEFAULT_SIZE;
	const { x, y, width, height } = saved;
	return onSomeDisplay(saved) ? { x, y, width, height } : { width, height };
}

export function restoreMaximized(win: BrowserWindow): void {
	if (readSavedBounds()?.maximized) win.maximize();
}

export function rememberWindowBounds(win: BrowserWindow): void {
	win.on('close', () => {
		if (win.isDestroyed() || win.isFullScreen() || win.isMinimized()) return;
		writeSettings({ windowBounds: { ...win.getNormalBounds(), maximized: win.isMaximized() } });
	});
}
