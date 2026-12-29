// GitHub's device flow in the window, as VS Code's GitHub authentication shows it: a dialog with the one-time code
// and Copy & Continue to Browser, then a notice that waits, with Cancel, until the code has been typed at GitHub.
import { promptAsk } from '$lib/modals/confirm.svelte';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';

export type DeviceCodeStart = { ok: boolean; userCode?: string; verificationUri?: string; failure?: string; error?: string };
export type DeviceCodeFinish = {
	ok: boolean;
	login?: string;
	failure?: 'cancelled' | 'expired' | 'denied' | 'unavailable' | 'network' | 'other';
	error?: string;
};
export type DeviceCodeFlow = {
	start: () => Promise<DeviceCodeStart>;
	open: () => Promise<void>;
	finish: () => Promise<DeviceCodeFinish>;
	cancel: () => Promise<void>;
};

function failureText(res: DeviceCodeFinish): string {
	if (res.failure === 'expired') return m.github_signin_expired();
	if (res.failure === 'denied') return m.github_signin_denied();
	if (res.failure === 'network') return m.github_signin_network();
	return res.error ?? m.github_signin_failed_generic();
}

function asFailure(e: unknown) {
	return { ok: false, failure: 'network', error: e instanceof Error ? e.message : String(e) } as const;
}

/** the account's login, or null when it did not happen */
export async function signInWithDeviceCode(flow: DeviceCodeFlow): Promise<string | null> {
	const start = await flow.start().catch(asFailure);
	if (!start.ok || !start.userCode || !start.verificationUri) {
		toaster.error({ title: m.github_signin_failed(), description: start.error ?? m.github_signin_network() });
		return null;
	}
	const code = start.userCode;
	const go = await promptAsk({
		title: m.github_signin_title(),
		message: m.github_your_code({ code }),
		detail: m.github_code_detail(),
		buttons: [
			{ id: 'go', label: m.github_copy_continue(), primary: true },
			{ id: 'cancel', label: m.vcs_cancel() }
		],
		cancelId: 'cancel'
	});
	if (go !== 'go') {
		void flow.cancel();
		return null;
	}
	await navigator.clipboard.writeText(code).catch(() => {});
	await flow.open();
	const waiting = toaster.create({
		type: 'loading',
		title: m.github_waiting_title(),
		description: m.github_waiting({ uri: start.verificationUri.replace(/^https?:\/\//, ''), code }),
		duration: Infinity,
		action: { label: m.vcs_cancel(), onClick: () => void flow.cancel() }
	});
	const res = await flow.finish().catch(asFailure);
	toaster.dismiss(waiting);
	if (!res.ok || !res.login) {
		if (res.failure !== 'cancelled') toaster.error({ title: m.github_signin_failed(), description: failureText(res) });
		return null;
	}
	return res.login;
}
