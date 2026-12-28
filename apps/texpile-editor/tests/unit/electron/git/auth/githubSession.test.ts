// GitHub ends a sign-in's token after eight hours; the sign-in outlives it, and only GitHub's no ends it
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ reply: null as unknown, calls: [] as string[], kept: new Map<string, string>() }));

vi.mock('electron', () => ({
	BrowserWindow: {},
	ipcMain: { handle: () => {} },
	shell: {},
	net: {
		fetch: async (_url: string, init: { body?: string }) => {
			h.calls.push(init.body ?? '');
			if (h.reply instanceof Error) throw h.reply;
			return { ok: true, status: 200, json: async () => h.reply };
		}
	}
}));
vi.mock('../../../../../../../electron/src/windows/windowRegistry', () => ({ focusWindow: () => {} }));

import {
	forgetGithubSession,
	githubAccount,
	githubSession,
	registerGithubAuthIpc
} from '../../../../../../../electron/src/git/auth/githubSession';

const KEY = 'texpile:github-session';
registerGithubAuthIpc(
	() =>
		({
			available: true,
			recall: (k: string) => h.kept.get(k) ?? null,
			keep: (all: [string, string][]) => all.forEach(([k, v]) => h.kept.set(k, v)),
			forget: (all: string[]) => all.forEach((k) => h.kept.delete(k))
		}) as never
);

beforeEach(() => {
	h.calls = [];
	h.kept.set(KEY, JSON.stringify({ token: 'old', login: 'ada', id: 1, scopes: [], expiresAt: Date.now() - 1000, refreshToken: 'r1' }));
});

it('renews a token that ran out once for everyone who asks, and keeps the new one', async () => {
	h.reply = { access_token: 'new', expires_in: 28_800, refresh_token: 'r2' };
	const [a, b] = await Promise.all([githubSession(), githubSession()]);
	expect([a?.token, b?.token, h.calls.length]).toEqual(['new', 'new', 1]);
	expect(JSON.parse(h.kept.get(KEY)!)).toMatchObject({ token: 'new', login: 'ada', refreshToken: 'r2' });
	// a git operation that began with the old token and was refused
	forgetGithubSession('old');
	expect(githubAccount()?.login).toBe('ada');
});

it('stays signed in offline, and signs out when GitHub refuses the renewal', async () => {
	h.reply = new Error('offline');
	await expect(githubSession()).rejects.toThrow('offline');
	expect(githubAccount()?.login).toBe('ada');
	h.reply = { error: 'bad_refresh_token' };
	expect(await githubSession()).toBeNull();
	expect(githubAccount()).toBeNull();
});
