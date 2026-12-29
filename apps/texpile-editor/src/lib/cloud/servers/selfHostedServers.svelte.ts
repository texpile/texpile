// the servers added in Preferences besides Texpile's own; their keys stay in the main process
import { m } from '$lib/paraglide/messages';
import { toaster } from '$lib/modals/toaster-svelte';
import { updateUserData, userData } from '$lib/storage/userData';
import { cloudBridge, type AddServerResult } from '../cloudBridge';
import { forgetKnownProjects } from '../projects/knownProjects';
import { serverAddressOf } from './serverAddress';

/** `signedOut`: it refused the key, or this computer has no keychain to keep it in */
export type SelfHostedServer = { address: string; name: string; login: string; signedOut?: boolean };

const FAILED: Record<Extract<AddServerResult, { ok: false }>['failure'], () => string> = {
	unreachable: () => m.cloud_server_unreachable(),
	'no-server': () => m.cloud_server_none(),
	newer: () => m.cloud_server_newer(),
	refused: () => m.cloud_server_refused()
};

class SelfHostedServers {
	get list(): SelfHostedServer[] {
		return userData.current.projectServers;
	}

	/** those a project can be made on */
	get connected(): SelfHostedServer[] {
		return this.list.filter((s) => !s.signedOut);
	}

	get(address: string): SelfHostedServer | null {
		return this.list.find((s) => s.address === address) ?? null;
	}

	private put(server: SelfHostedServer): void {
		const known = this.list.some((s) => s.address === server.address);
		updateUserData({
			projectServers: known ? this.list.map((s) => (s.address === server.address ? server : s)) : [...this.list, server]
		});
	}

	/** why it was not added, or '' when it was. Adding one again gives it a new key */
	async add(typed: string, key: string): Promise<string> {
		const bridge = cloudBridge();
		const address = serverAddressOf(typed);
		if (!bridge || !address) return m.cloud_server_bad_address();
		try {
			const added = await bridge.addServer(address, key.trim());
			if (!added.ok) return FAILED[added.failure]();
			this.put({ address, name: added.name, login: added.login });
			return '';
		} catch (e) {
			return m.cloud_error({ message: e instanceof Error ? e.message : String(e) });
		}
	}

	async remove(address: string): Promise<void> {
		updateUserData({ projectServers: this.list.filter((s) => s.address !== address) });
		forgetKnownProjects(address);
		await cloudBridge()?.removeServer(address);
	}

	needsKey(address: string): void {
		const server = this.get(address);
		if (!server || server.signedOut) return;
		this.put({ ...server, signedOut: true });
		toaster.info({ title: m.cloud_server_signed_out({ name: server.name }) });
	}
}

export const selfHostedServers = new SelfHostedServers();
