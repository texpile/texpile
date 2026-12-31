import { DEFAULT_COLLAB_RELAY_URL } from '$lib/settings';

/** the transport strips trailing slashes, so they are the same address here too */
export function isDefaultRelay(address: string): boolean {
	return address.trim().replace(/\/+$/, '') === DEFAULT_COLLAB_RELAY_URL;
}
