import { BrowserWindow } from 'electron';
import type { OverleafAccount } from './overleafTypes';
import { forgetCsrfToken, readAccountPage } from './overleafPage';
import { closeConnectionsOnServerChange } from './overleafConnections';
import { normalizeServer, overleafPartition, writeServer } from './overleafSession';

let signInWindow: BrowserWindow | null = null;

export async function account(): Promise<OverleafAccount | null> {
	try {
		return await readAccountPage();
	} catch (err) {
		if (err instanceof Error && err.message === 'network') return null;
		throw err;
	}
}

export async function signIn(parent: BrowserWindow | null, serverInput: string): Promise<OverleafAccount | null> {
	const server = normalizeServer(serverInput);
	if (signInWindow && !signInWindow.isDestroyed()) {
		signInWindow.focus();
		return new Promise((resolve) => signInWindow!.once('closed', () => resolve(account())));
	}
	const win = new BrowserWindow({
		parent: parent ?? undefined,
		width: 900,
		height: 760,
		title: 'Sign in to Overleaf',
		autoHideMenuBar: true,
		webPreferences: { partition: 'persist:overleaf', contextIsolation: true, nodeIntegration: false, sandbox: true }
	});
	signInWindow = win;
	win.removeMenu();
	return new Promise((resolve, reject) => {
		let settled = false;
		let checking = false;
		function finish(result: OverleafAccount | null) {
			if (settled) return;
			settled = true;
			signInWindow = null;
			if (!win.isDestroyed()) win.close();
			resolve(result);
		}
		async function check() {
			if (checking || settled || win.isDestroyed()) return;
			const url = win.webContents.getURL();
			if (!url.startsWith(`${server}/`) || url.startsWith(`${server}/login`)) return;
			checking = true;
			try {
				const found = await readAccountPage(server);
				if (found) {
					writeServer(server);
					finish(found);
				}
			} catch {
				// the page may still be mid-redirect; the next navigation checks again
			} finally {
				checking = false;
			}
		}
		win.webContents.on('did-navigate', () => void check());
		win.webContents.on('did-navigate-in-page', () => void check());
		win.on('closed', () => {
			signInWindow = null;
			if (!settled) {
				settled = true;
				resolve(null);
			}
		});
		void win.loadURL(`${server}/login`).catch((err: { code?: string }) => {
			// a redirect that replaces the first load reports ERR_ABORTED
			if (err.code === 'ERR_ABORTED' || settled) return;
			settled = true;
			signInWindow = null;
			if (!win.isDestroyed()) win.close();
			reject(new Error('network'));
		});
	});
}

export async function signOut(): Promise<void> {
	closeConnectionsOnServerChange();
	forgetCsrfToken();
	await overleafPartition().clearStorageData();
	await overleafPartition().clearCache();
}
