import { viewing, viewOnly } from '$lib/comments/activeSuggestions.svelte';
import { settings } from '$lib/settings';
import { serverSocketUrl } from '$lib/cloud/servers/serverAddress';
import { ConnectionWatch } from './connectionWatch';
import { normalizeShareCode } from './e2e/shareCode';
import { pendingJoin, pendingJoinName, type JoinTarget } from './joinLink.svelte';
import { RelayTransport } from './transport';

/** a room that slept reads its whole repo from GitHub before it answers */
export function joinTimeoutMs(cloud: boolean): number {
	return cloud ? 30_000 : 8000;
}

/** the way to a host's relay, or to the shared projects server, which answers pings */
export function joinTransport(
	{ cloud, server }: JoinTarget,
	keys: { roomId: string; joinProof: string },
	receiving: () => boolean
): RelayTransport {
	const { cloudServerUrl, collabRelayUrl } = settings.current;
	const url = !cloud ? collabRelayUrl : server ? serverSocketUrl(server) : cloudServerUrl;
	return new RelayTransport(url.trim(), keys.roomId, keys.joinProof, undefined, cloud ? new ConnectionWatch(receiving) : undefined);
}

/** the code a guest joined with, for the owner's Share, and whether its shared project's link only views */
export class GuestCloudLink {
	code = $state('');
	/** the self-hosted server the project is on, or '' for Texpile's */
	server = $state('');
	viewOnly = $state(false);

	joined({ code, server }: Pick<JoinTarget, 'code' | 'server'>): void {
		this.code = normalizeShareCode(code);
		this.server = server;
	}

	/** Can view keeps the window in Viewing; back to Can edit lets it out */
	toldRole(role: 'edit' | 'view'): void {
		this.viewOnly = viewOnly.current = viewing.current = role === 'view';
	}

	/** the join form keeps the link, so a paused project can be tried again */
	keepForJoinForm(name: string): void {
		pendingJoin.current = { code: this.code, cloud: true, server: this.server };
		pendingJoinName.current = name;
	}

	reset(): void {
		this.code = this.server = '';
		this.viewOnly = viewOnly.current = false;
	}
}
