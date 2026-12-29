// The window starts and cancels a GitHub sign-in and learns the account name, never the token.
import { BrowserWindow, ipcMain, shell } from 'electron';
import { focusWindow } from '../../windows/windowRegistry';
import { accountOf, githubSignInAvailable, pollForToken, requestDeviceCode, type DeviceCode, type SignInResult } from './githubAuth';
import { forgetGithubSession, githubAccount, githubFetch, keepGithubSessionIn, keepGithubSignIn } from './githubSession';
import type { SignIns } from './gitSignIns';

let pending: { code: DeviceCode; abort: AbortController } | null = null;

async function finish(): Promise<SignInResult> {
	const p = pending;
	if (!p) return { ok: false, failure: 'other' };
	try {
		const got = await pollForToken(githubFetch, p.code, p.abort.signal);
		if ('failure' in got) return { ok: false, failure: got.failure, error: got.error };
		const account = await accountOf(githubFetch, got.token);
		if (!account) return { ok: false, failure: 'other', error: 'GitHub did not say whose token this is' };
		keepGithubSignIn(got, account);
		return { ok: true, login: account.login };
	} catch (e) {
		return { ok: false, failure: 'network', error: e instanceof Error ? e.message : String(e) };
	} finally {
		if (pending === p) pending = null;
	}
}

export function registerGithubAuthIpc(signIns: () => SignIns): void {
	keepGithubSessionIn(signIns);
	ipcMain.handle('github:available', () => githubSignInAvailable());
	ipcMain.handle('github:account', () => githubAccount()?.login ?? null);
	// step one: the code to show; the device code GitHub polls with stays here
	ipcMain.handle('github:startSignIn', async () => {
		if (!githubSignInAvailable()) return { ok: false, failure: 'unavailable' };
		pending?.abort.abort();
		try {
			const code = await requestDeviceCode(githubFetch);
			pending = { code, abort: new AbortController() };
			return { ok: true, userCode: code.userCode, verificationUri: code.verificationUri };
		} catch (e) {
			return { ok: false, failure: 'network', error: e instanceof Error ? e.message : String(e) };
		}
	});
	// GitHub's own page, in the browser: the address came from GitHub and was checked in requestDeviceCode
	ipcMain.handle('github:openVerification', () => (pending ? shell.openExternal(pending.code.verificationUri) : undefined));
	ipcMain.handle('github:finishSignIn', async (e) => {
		const res = await finish();
		// they approved it in the browser, which does not lead back here
		const w = BrowserWindow.fromWebContents(e.sender);
		if (res.ok && w) focusWindow(w);
		return res;
	});
	ipcMain.handle('github:cancelSignIn', () => {
		pending?.abort.abort();
		return true;
	});
	ipcMain.handle('github:signOut', () => {
		forgetGithubSession();
		return true;
	});
}
