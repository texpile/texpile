// the GitHub account Texpile's own server lists projects for: the one signed in here, once it was used for one
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { userData } from '$lib/storage/userData';
import { cloudBridge } from './cloudBridge';
import { forgetKnownProjects } from './projects/knownProjects';
import { TEXPILE_SERVER } from './servers/serverAddress';

class CloudAccount {
	/** the login of last time until the keychain answers */
	login = $state<string | null>(userData.current.sharedProjects?.login ?? null);
	checked = $state(false);
	connecting = $state(false);

	get available(): boolean {
		return !!cloudBridge();
	}

	async refresh(): Promise<void> {
		this.login =
			(await cloudBridge()
				?.account()
				.catch(() => null)) ?? null;
		this.checked = true;
		if (!this.login) forgetKnownProjects(TEXPILE_SERVER);
	}

	async disconnect(): Promise<void> {
		this.login = null;
		forgetKnownProjects(TEXPILE_SERVER);
		await cloudBridge()?.disconnect();
	}

	/** the server refused the session: connected no more */
	signedOut(): void {
		this.login = null;
		forgetKnownProjects(TEXPILE_SERVER);
		toaster.info({ title: m.cloud_signed_out() });
	}
}

export const cloudAccount = new CloudAccount();
