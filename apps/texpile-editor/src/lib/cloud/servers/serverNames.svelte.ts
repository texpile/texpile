import { SvelteMap } from 'svelte/reactivity';
import { cloudBridge } from '../cloudBridge';
import { selfHostedServers } from './selfHostedServers.svelte';
import { TEXPILE_SERVER } from './serverAddress';

// what servers a link led to call themselves, when they are not among the added ones
const asked = new SvelteMap<string, string>();

export function serverName(address: string): string {
	return selfHostedServers.get(address)?.name ?? asked.get(address) ?? address;
}

export async function askServerName(address: string): Promise<void> {
	if (selfHostedServers.get(address) || asked.has(address)) return;
	const name = await cloudBridge()
		?.serverName(address)
		.catch(() => null);
	if (name) asked.set(address, name);
}

/** what keeps the files and history of a server's projects, by name */
export function serverStorageName(address: string): string {
	return address === TEXPILE_SERVER ? 'GitHub' : serverName(address);
}
