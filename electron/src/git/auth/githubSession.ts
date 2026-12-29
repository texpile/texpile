// The GitHub sign-in's session (githubAuth.ts): kept sealed in the same keychain-backed store as
// git's typed sign-ins (gitSignIns.ts), so Forget saved Git sign-ins forgets it too, and held in
// memory only where there is no keychain. The token itself never leaves this process.
import { net } from 'electron';
import { GITHUB_SCOPES, renewToken, sessionExpired, type GithubSession, type GithubToken } from './githubAuth';
import type { SignIns } from './gitSignIns';

const KEY = 'texpile:github-session';

let store: (() => SignIns) | null = null;
let memory: GithubSession | null = null;

/** where the session is kept; until this is called nobody is signed in */
export function keepGithubSessionIn(signIns: () => SignIns): void {
	store = signIns;
}

export function githubFetch(url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<Response> {
	return net.fetch(url, init);
}

function stored(): GithubSession | null {
	if (memory) return memory;
	const sealed = store?.().recall(KEY);
	if (!sealed) return null;
	try {
		const parsed = JSON.parse(sealed) as GithubSession;
		return typeof parsed.token === 'string' && typeof parsed.login === 'string' ? parsed : null;
	} catch {
		return null;
	}
}

/** who is signed in, or null; a token that ran out for good is signed out, so git's next question
 *  offers the sign-in again instead of failing with the old token */
export function githubAccount(): { login: string; id: number } | null {
	const session = stored();
	if (session && sessionExpired(session) && !session.refreshToken) {
		forgetGithubSession();
		return null;
	}
	return session;
}

// a refresh token works once, so everyone who asks meanwhile waits for the same renewal
let renewing: Promise<GithubSession | null> | null = null;

/** the sign-in with a token that works, renewed when it ran out; throws when GitHub cannot be reached for that */
export async function githubSession(): Promise<GithubSession | null> {
	if (!githubAccount()) return null;
	const session = stored();
	if (!session?.refreshToken || !sessionExpired(session)) return session;
	renewing ??= renew(session, session.refreshToken).finally(() => (renewing = null));
	return renewing;
}

async function renew(session: GithubSession, refreshToken: string): Promise<GithubSession | null> {
	const got = await renewToken(githubFetch, refreshToken);
	// signed out, or in again, while GitHub was answering
	if (stored()?.token !== session.token) return githubSession();
	if (!got) {
		forgetGithubSession();
		return null;
	}
	const renewed = sessionOf(got, session);
	keep(renewed);
	return renewed;
}

function sessionOf(got: GithubToken, account: { login: string; id: number }): GithubSession {
	return {
		token: got.token,
		login: account.login,
		id: account.id,
		scopes: GITHUB_SCOPES,
		...(got.expiresIn ? { expiresAt: Date.now() + got.expiresIn * 1000 } : {}),
		...(got.refreshToken ? { refreshToken: got.refreshToken } : {})
	};
}

/** signed in with a new token */
export function keepGithubSignIn(got: GithubToken, account: { login: string; id: number }): void {
	keep(sessionOf(got, account));
}

function keep(session: GithubSession): void {
	const s = store?.();
	if (s?.available) s.keep([[KEY, JSON.stringify(session)]]);
	else memory = session;
}

/** signed out: here, and wherever a refused token should not be tried again. `refused`: only while
 *  that token is the one kept, since a renewal ends the old one */
export function forgetGithubSession(refused?: string): void {
	if (refused !== undefined && stored()?.token !== refused) return;
	memory = null;
	store?.().forget([KEY]);
}
