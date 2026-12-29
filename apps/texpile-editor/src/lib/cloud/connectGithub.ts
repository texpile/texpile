// Shared projects start with the GitHub sign-in Source Control uses. Texpile's server learns of it only here, when the
// person asks for shared projects
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { githubStatus, signInToGithub } from '$lib/workspace/scm/remote/githubSignIn.svelte';
import { cloudAccount } from './cloudAccount.svelte';
import { cloudBridge } from './cloudBridge';

async function connect(): Promise<string | null> {
	const bridge = cloudBridge();
	if (!bridge) return null;
	await githubStatus.refresh();
	if (!githubStatus.current.login && !(await signInToGithub())) return null;
	let res = await bridge.connect();
	// a sign-in revoked on GitHub is made again
	if (!res.ok && res.failure === 'signed-out') {
		if (!(await signInToGithub())) return null;
		res = await bridge.connect();
	}
	if (!res.ok) throw new Error(res.error ?? m.github_signin_failed_generic());
	return res.login;
}

/** the login, or null when it did not happen */
export async function connectGithub(): Promise<string | null> {
	if (cloudAccount.connecting) return null;
	cloudAccount.connecting = true;
	try {
		const login = await connect();
		if (login) cloudAccount.login = login;
		return login;
	} catch (e) {
		toaster.error({ title: m.cloud_connect_failed(), description: e instanceof Error ? e.message : String(e) });
		return null;
	} finally {
		cloudAccount.connecting = false;
	}
}
