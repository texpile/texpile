// The GitHub sign-in (deviceCodeSignIn.ts), one for Source Control and shared projects. The token stays in the main process
// (electron/src/git/auth/githubSession.ts); the window only ever learns the account's name.
import { cloudAccount } from '$lib/cloud/cloudAccount.svelte';
import { nativeBridge } from '../../fileSystem';
import { signInWithDeviceCode, type DeviceCodeFinish as Finish, type DeviceCodeStart as Start } from './deviceCodeSignIn';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';

/** Optional: an older preload predates it, and GitHub is signed in to the way git always did */
export type GithubAuthBridge = {
	githubSignInAvailable?: () => Promise<boolean>;
	githubAccount?: () => Promise<string | null>;
	githubStartSignIn?: () => Promise<Start>;
	githubOpenVerification?: () => Promise<void>;
	githubFinishSignIn?: () => Promise<Finish>;
	githubCancelSignIn?: () => Promise<boolean>;
	githubSignOut?: () => Promise<boolean>;
	gitAskpassUseGithub?: (id: number) => Promise<boolean>;
};

// whether the browser sign-in is offered and who is signed in, for the palette's account commands
let status = $state<{ available: boolean; login: string | null }>({ available: false, login: null });
export const githubStatus = {
	get current() {
		return status;
	},
	async refresh(): Promise<void> {
		status = { available: await githubSignInAvailable(), login: await githubAccount() };
	}
};

export async function githubSignInAvailable(): Promise<boolean> {
	try {
		return !!(await nativeBridge()?.githubSignInAvailable?.());
	} catch {
		return false;
	}
}

export async function githubAccount(): Promise<string | null> {
	try {
		return (await nativeBridge()?.githubAccount?.()) ?? null;
	} catch {
		return null;
	}
}

/** the whole flow; resolves to the account's login, or null when it did not happen */
export async function signInToGithub(): Promise<string | null> {
	const n = nativeBridge();
	if (!n?.githubStartSignIn || !n.githubFinishSignIn) return null;
	const login = await signInWithDeviceCode({
		start: n.githubStartSignIn,
		open: async () => n.githubOpenVerification?.(),
		finish: n.githubFinishSignIn,
		cancel: async () => void n.githubCancelSignIn?.()
	});
	if (!login) return null;
	toaster.success({ title: m.github_signed_in({ login }) });
	await githubStatus.refresh();
	return login;
}

export async function signOutOfGithub(): Promise<void> {
	const login = await githubAccount();
	await cloudAccount.disconnect();
	await nativeBridge()?.githubSignOut?.();
	void githubStatus.refresh();
	if (login) toaster.success({ title: m.github_signed_out({ login }) });
}

/** a git question for github.com, answered by signing in instead of typing a token */
export async function answerWithGithub(questionId: number): Promise<boolean> {
	if (!(await signInToGithub())) return false;
	try {
		return !!(await nativeBridge()?.gitAskpassUseGithub?.(questionId));
	} catch {
		return false;
	}
}
