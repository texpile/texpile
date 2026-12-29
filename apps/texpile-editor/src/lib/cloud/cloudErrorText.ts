import { m } from '$lib/paraglide/messages';
import { CloudApiError } from './cloudApi';
import { TEXPILE_SERVER } from './servers/serverAddress';
import { serverName } from './servers/serverNames.svelte';

const TEXT: Record<string, (server: string) => string> = {
	offline: (server) => (server === TEXPILE_SERVER ? m.cloud_error_offline() : m.cloud_error_server_offline({ name: serverName(server) })),
	'too-many-projects': () => m.cloud_error_projects(),
	'too-many-links': () => m.cloud_error_links()
};

/** a failed call in words the owner can act on */
export function cloudErrorText(e: unknown): string {
	const known = e instanceof CloudApiError ? TEXT[e.code] : undefined;
	return known?.((e as CloudApiError).server) ?? m.cloud_error({ message: e instanceof Error ? e.message : String(e) });
}
