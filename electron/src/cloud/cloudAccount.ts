// The GitHub sign-in on Texpile's own shared projects server. The server reads the sign-in's token once and answers with
// a session token of its own; both stay in this process, and the window learns the login only.
import { DEFAULT_SETTINGS, readSettings } from '../appSettings';
import { forgetGithubSession, githubAccount, githubSession } from '../git/auth/githubSession';
import { cloudVault } from './cloudVault';
import { serverRequest, type CloudReply } from './serverRequest';

type CloudConnection = { session: string; githubId: number };
export type ConnectResult = { ok: true; login: string } | { ok: false; failure: 'signed-out' | 'other'; error?: string };

function httpUrl(url: unknown): string {
	return String(url ?? '')
		.replace(/^ws/, 'http')
		.replace(/\/+$/, '');
}

function cloudServer(): string {
	return httpUrl(readSettings().cloudServerUrl);
}

// the sign-in's token can write to every repo, so an address put into the settings file never gets it
function mayReadToken(server: string): boolean {
	return server === httpUrl(DEFAULT_SETTINGS.cloudServerUrl) || ['127.0.0.1', 'localhost'].includes(new URL(server).hostname);
}

// one connection per server, so a development server never sees the real one's session
function key(): string {
	return `cloud:${cloudServer()}`;
}

/** null as well when another GitHub account signed in since */
function connection(): CloudConnection | null {
	const kept = cloudVault().recall(key());
	const github = githubAccount();
	if (!kept || !github) return null;
	try {
		const c = JSON.parse(kept) as CloudConnection;
		return c.githubId === github.id ? c : null;
	} catch {
		return null;
	}
}

function forget(): void {
	cloudVault().forget([key()]);
}

export async function cloudAccount(): Promise<string | null> {
	return connection() ? (githubAccount()?.login ?? null) : null;
}

/** sign in to the server as the GitHub account that is signed in here */
export async function connect(): Promise<ConnectResult> {
	const github = await githubSession();
	if (!github) return { ok: false, failure: 'signed-out' };
	const server = cloudServer();
	if (!mayReadToken(server)) return { ok: false, failure: 'other', error: `${server} is not Texpile's server` };
	const res = await serverRequest(server, 'POST', '/auth', { body: { token: github.token } });
	if (res.status === 401) {
		// revoked on GitHub
		forgetGithubSession(github.token);
		return { ok: false, failure: 'signed-out' };
	}
	if (res.status !== 200 || !res.body) return { ok: false, failure: 'other', error: `The server answered ${res.status}` };
	const { session } = res.body as { session: string };
	cloudVault().keep([[key(), JSON.stringify({ session, githubId: github.id } satisfies CloudConnection)]]);
	return { ok: true, login: github.login };
}

export async function disconnect(): Promise<void> {
	const c = connection();
	forget();
	if (c) await serverRequest(cloudServer(), 'DELETE', '/auth', { token: c.session }).catch(() => {});
}

/** a call to the owner's API; a session the server no longer knows is made again from the sign-in */
export async function cloudCall(method: string, path: string, body?: unknown): Promise<CloudReply> {
	const c = connection();
	if (!c) return { status: 401, body: { error: 'signed-out' } };
	const res = await serverRequest(cloudServer(), method, path, { body, token: c.session });
	if (res.status !== 401) return res;
	const again = await connect();
	const renewed = again.ok ? connection() : null;
	if (renewed) return serverRequest(cloudServer(), method, path, { body, token: renewed.session });
	if (!again.ok && again.failure === 'other') throw new Error(again.error);
	forget();
	return res;
}
