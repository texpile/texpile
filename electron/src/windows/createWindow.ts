// Builds one workspace window: chrome, guards on what it may navigate or open, the held close
// for unsaved edits, and the registry bookkeeping tied to its lifetime.
import { app, BrowserWindow, dialog, shell } from 'electron';
import * as path from 'node:path';
import { readSettings } from '../appSettings';
import { isDev } from '../appIdentity';
import { stopWorkspaceWatch } from '../fs/workspaceWatch';
import { orderForPlatform } from '../ipc/messageBoxOrder';
import { forgetWindow } from '../mcp/windowState';
import { forgetWindowChrome, watchWindowState } from '../windowChrome';
import { applySavedGlass, GLASS_AT_CREATION } from '../windowGlass';
import { releaseDraftFor } from '../ipc/draftIpc';
import { initialWindowBounds, rememberWindowBounds, restoreMaximized } from './windowBounds';
import {
	windowRoots,
	pendingOpens,
	pendingCloses,
	childOwners,
	isQuitting,
	cancelQuit,
	persistOpenFolders,
	type PendingOpen
} from './windowRegistry';

const HUNG_RENDERER_MS = 10_000;

export function chromeColors(): { height: number; color: string; symbolColor: string; background: string } {
	const s = readSettings();
	// eight digits too: a transparent window saves its button strip as #00000000
	function hex(v: unknown, fallback: string): string {
		return typeof v === 'string' && /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : fallback;
	}
	const h = Number(s.chromeHeight);
	return {
		height: Number.isFinite(h) && h > 0 ? h : 32,
		color: hex(s.chromeColor, '#ffffff'),
		symbolColor: hex(s.chromeSymbolColor, '#000000'),
		background: hex(s.chromeBackground, '#ffffff')
	};
}

export function startUrl(): string {
	if (isDev) return process.env.ELECTRON_START_URL || 'http://127.0.0.1:5173';
	return 'app://bundle/index.html';
}

export function createWindow(url: string, pending?: PendingOpen): BrowserWindow {
	const win = new BrowserWindow({
		...initialWindowBounds(),
		// below this the panes clip each other and the toolbar overflows
		// 900 was set when the toolbars could only clip: every bar now collapses into its own "..."
		// instead, so a narrow window stays usable. The floor is the pane layout rather than the
		// chrome now - the sidebar's 180 minimum plus the editor's 360 reserve, plus window frame.
		minWidth: 700,
		minHeight: 600,
		title: 'Texpile',
		icon: path.join(__dirname, '..', 'icon.png'),
		backgroundColor: chromeColors().background,
		...GLASS_AT_CREATION,
		// Custom title bar (TitleBar.svelte). Frameless on Windows/Linux so the menus, the app icon
		// and the window buttons share one row instead of costing two - VS Code's layout, and the
		// reason its chrome is a third the height of ours was.
		//
		// macOS keeps a real frame: `hiddenInset` hides the title bar but leaves the traffic lights,
		// the double-click-to-zoom behaviour and the system menu bar, none of which a frameless
		// window can reproduce. There the menus live in the native bar instead (windowChrome.ts).
		//
		// Off macOS the buttons themselves are Chromium's, not ours: titleBarOverlay reserves a strip
		// at the end of our own title bar and draws minimise / maximise / close into it. Two reasons,
		// one per platform. On Linux the button set is a user setting (GNOME's button-layout,
		// gtk-decoration-layout) - which buttons exist and which side they sit on - and nothing in
		// Electron exposes it, so a hand-drawn set is wrong for anyone who changed it, and wrong by
		// default on stock GNOME, which shows close alone. On Windows 11 a real maximise button pops
		// the Snap Layouts picker on hover; buttons we draw ourselves do not, and that is a feature
		// silently missing today. The overlay restores it.
		//
		// The colours come from whatever the renderer last reported (windowOverlay.ts persists them
		// through registerWindowChrome). They cannot be derived here - the theme lives in
		// localStorage, which only the renderer can read - and Chromium paints the overlay before any
		// HTML exists, so without a remembered value the buttons spend the load in a pale strip on a
		// blank window. The light defaults are the genuine first run only.
		...(process.platform === 'darwin'
			? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 12, y: 10 } }
			: {
					// BOTH, and the pair is load-bearing. `frame: false` alone removes the standard
					// window controls outright, and titleBarOverlay has nothing left to draw - no
					// error, just no buttons. `titleBarStyle: 'hidden'` is what keeps them alive to
					// be overlaid.
					titleBarStyle: 'hidden' as const,
					frame: false,
					titleBarOverlay: {
						height: chromeColors().height,
						color: chromeColors().color,
						symbolColor: chromeColors().symbolColor
					}
				}),
		webPreferences: {
			preload: path.join(__dirname, 'preload.js'),
			contextIsolation: true,
			nodeIntegration: false,
			spellcheck: false,
			// explicit (it IS the default): the preload/bridges must never reach any subframe;
			// the renderer CSP forbids frames entirely (frame-src 'none'), this backs that up
			nodeIntegrationInSubFrames: false,
			// Always available, packaged or not, reached through Help > Toggle Developer Tools. No key
			// binding anywhere: a writer must never open a debugger by fumbling a shortcut mid-sentence.
			devTools: true
		}
	});
	// capture now: webContents is gone by the time 'closed' fires
	const wcId = win.webContents.id;
	restoreMaximized(win);
	rememberWindowBounds(win);
	watchWindowState(win); // feeds the title bar's maximise / restore state
	applySavedGlass(win, chromeColors().background);
	windowRoots.set(wcId, null);
	if (pending) pendingOpens.set(wcId, pending);
	win.loadURL(url);
	win.webContents.on('did-finish-load', () => {
		// escape hatch for a wedged renderer, where the in-app View menu can no longer answer
		if (isDev && process.env.TEXPILE_OPEN_DEVTOOLS) win.webContents.openDevTools();
		// restore the saved whole-window zoom before the first paint the user sees
		const z = Number(readSettings().uiZoom);
		if (Number.isFinite(z) && z > 0) win.webContents.setZoomFactor(z);
		const p = pendingOpens.get(wcId);
		if (p) {
			pendingOpens.delete(wcId);
			win.webContents.send(p.kind === 'file' ? 'main:open-path' : 'main:open-folder', p.path);
		}
	});
	// The window.opens the renderer is allowed: the popped-out preview pane and an editor dragged out of the window,
	// about:blank children the opener fills by DOM portal (lib/childWindows). Same-origin about:blank shares the
	// opener's renderer process, which is the whole design - the components keep their stores and sockets. The url
	// check matters: the Typst preview iframe shares this handler, so without it any framed page could mint a window
	// under our name and navigate it anywhere.
	win.webContents.setWindowOpenHandler(({ url: target, frameName }) => {
		const preview = frameName === 'texpile-preview';
		if ((preview || /^texpile-editor-\d+$/.test(frameName)) && target === 'about:blank') {
			return {
				action: 'allow',
				overrideBrowserWindowOptions: {
					// an editor opens where it was dropped, at the size the renderer asked for in its features
					...(preview && { width: 720, height: 960 }),
					minWidth: 360,
					minHeight: 400,
					// a plain framed OS window: the custom title bar machinery stays in the main window
					frame: true,
					titleBarStyle: 'default',
					autoHideMenuBar: true,
					icon: path.join(__dirname, '..', 'icon.png'),
					backgroundColor: chromeColors().background,
					...GLASS_AT_CREATION
				}
			};
		}
		if (/^https?:/.test(target)) shell.openExternal(target);
		return { action: 'deny' };
	});
	// a popup (the preview, an editor): same guards as the parent (its top frame is about:blank and must stay
	// that; its only legitimate subframe is the loopback-served Typst page), the saved zoom, and
	// a lifetime bounded by its opener - a preview outliving its workspace previews nothing
	win.webContents.on('did-create-window', (child) => {
		const z = Number(readSettings().uiZoom);
		if (Number.isFinite(z) && z > 0) child.webContents.setZoomFactor(z);
		applySavedGlass(child, chromeColors().background);
		child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
		child.webContents.on('will-navigate', (e) => e.preventDefault());
		child.webContents.on('will-frame-navigate', (event) => {
			if (event.isMainFrame) return;
			if (/^http:\/\/127\.0\.0\.1:\d+\//.test(event.url)) return;
			event.preventDefault();
		});
		function closeChild(): void {
			if (!child.isDestroyed()) child.close();
		}
		win.on('closed', closeChild);
		childOwners.set(child.webContents.id, win);
		const childId = child.webContents.id;
		child.on('closed', () => {
			childOwners.delete(childId);
			win.removeListener('closed', closeChild);
		});
	});
	// the renderer is a single-page app; the top frame must never navigate away from its own origin.
	// http/https go to the real browser, everything else (file:, data:, javascript:, ...) is dropped.
	// Belt-and-braces with the in-editor link handler: a defence against any content-driven navigation.
	win.webContents.on('will-navigate', (event, target) => {
		try {
			if (new URL(target).origin === new URL(win.webContents.getURL()).origin) return; // in-app
		} catch {
			/* unparseable target: fall through and block */
		}
		event.preventDefault();
		if (/^https?:/i.test(target)) shell.openExternal(target);
	});
	// will-navigate covers only the top frame. Subframes get exactly one destination: the Typst
	// preview page we prepared and serve ourselves on loopback. Everything else is blocked
	// wholesale, which backs up the renderer CSP's `frame-src http://127.0.0.1:*` rather than trusting it
	// alone - and, unlike the CSP, this guard also applies in dev, where the renderer is served by
	// Vite and carries no CSP of ours at all.
	win.webContents.on('will-frame-navigate', (event) => {
		if (event.isMainFrame) return;
		if (/^http:\/\/127\.0\.0\.1:\d+\//.test(event.url)) return;
		event.preventDefault();
	});
	// hold the close so the renderer can flush (autosave's 1.5s debounce) or prompt for unsaved
	// edits; the timeout guarantees a hung renderer can never make the window unclosable, and is long because a renderer
	// still busy when it ran out lost the last words typed
	let closeReady = false;
	win.on('close', (e) => {
		if (closeReady) return;
		if (!windowRoots.get(wcId)) return; // no claimed folder (start screen): nothing to flush
		if (win.webContents.isCrashed()) return; // nothing left to flush or to answer the hold
		e.preventDefault();
		// already held (double X-click, quit racing a click): keep the FIRST hold's timer — a
		// second arm would orphan it and the orphan force-closes through the renderer's modal
		if (pendingCloses.has(wcId)) return;
		win.webContents.send('app:before-close');
		const t = setTimeout(() => {
			pendingCloses.delete(wcId);
			closeReady = true;
			if (!win.isDestroyed()) win.close();
		}, HUNG_RENDERER_MS);
		pendingCloses.set(wcId, {
			settle: (proceed) => {
				clearTimeout(t);
				if (proceed) {
					closeReady = true;
					if (!win.isDestroyed()) win.close();
				} else if (isQuitting()) {
					cancelQuit(); // an aborted quit must un-freeze the openFolders snapshot and re-sync it
				}
			}
		});
	});
	// a renderer that dies (out of memory on a huge document) leaves a window that never repaints
	// and nothing inside it to ask for a reload, so main asks. The folder is re-armed so the reload
	// lands back in it; the renderer's own visualMountGuard keeps it out of the build that killed it.
	win.webContents.on('render-process-gone', (_e, details) => {
		if (details.reason === 'clean-exit' || details.reason === 'killed' || win.isDestroyed()) return;
		const root = windowRoots.get(wcId);
		const order = orderForPlatform(['Reload', 'Close'], 1);
		void dialog
			.showMessageBox(win, {
				type: 'error',
				message: 'Texpile stopped responding',
				detail: `The editor process ended (${details.reason}).${root ? ` Reload to reopen ${root.raw}.` : ''}`,
				buttons: order.buttons,
				defaultId: order.defaultId,
				cancelId: order.cancelId
			})
			.then(({ response }) => {
				if (win.isDestroyed()) return;
				if (order.original[response] !== 0) return win.destroy();
				if (root) pendingOpens.set(wcId, { kind: root.file ? 'file' : 'folder', path: root.raw });
				win.webContents.reload();
			});
	});
	win.on('closed', () => {
		windowRoots.delete(wcId);
		stopWorkspaceWatch(String(wcId));
		pendingOpens.delete(wcId);
		pendingCloses.delete(wcId);
		forgetWindow(wcId); // or a dead window keeps answering get_editor_state
		forgetWindowChrome(wcId); // and hand the macOS menu bar to whichever window is left
		// the closing window's preview lets go of its folder's engines
		releaseDraftFor(wcId);
		// last window closing means "quit" on win/linux: keep the snapshot for next launch
		if (BrowserWindow.getAllWindows().length > 0) persistOpenFolders();
		// the close hold cancelled the original quit; once every window has agreed, finish it
		// (macOS otherwise stays running with quitting latched and a frozen snapshot)
		else if (isQuitting()) app.quit();
	});
	return win;
}
