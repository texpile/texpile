import { cloudAccount } from '../cloudAccount.svelte';
import { selfHostedServers } from './selfHostedServers.svelte';
import { TEXPILE_SERVER } from './serverAddress';

/** who this computer is on a server; null when it is not signed in there */
export function serverLogin(server: string): string | null {
	if (server === TEXPILE_SERVER) return cloudAccount.login;
	const added = selfHostedServers.get(server);
	return added && !added.signedOut ? added.login : null;
}

/** the servers this computer is signed in to, Texpile's first */
export function signedInServers(): string[] {
	return [...(cloudAccount.login ? [TEXPILE_SERVER] : []), ...selfHostedServers.connected.map((s) => s.address)];
}

/** the server no longer takes this computer's sign-in */
export function signedOutOf(server: string): void {
	if (server === TEXPILE_SERVER) cloudAccount.signedOut();
	else selfHostedServers.needsKey(server);
}
