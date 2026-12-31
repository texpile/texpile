import { m } from '$lib/paraglide/messages';
import { settings } from '$lib/settings';
import { isDesktop } from '$lib/workspace/fileSystem';
import type { PrefsRowDef } from './prefsRows';

export const COLLABORATION_ROWS = [
	{ id: 'collab-name', tab: 'collaboration', label: () => m.prefs_collab_name(), note: () => m.prefs_collab_name_note() },
	{
		id: 'collab-relay',
		tab: 'collaboration',
		section: 'sharedSessions',
		label: () => m.prefs_collab_relay(),
		note: () => m.prefs_collab_relay_note(),
		shown: isDesktop
	},
	{
		id: 'cloud',
		tab: 'collaboration',
		section: 'sharedProjects',
		label: () => m.prefs_cloud_show(),
		note: () => m.prefs_cloud_note(),
		shown: isDesktop
	},
	{
		id: 'cloud-servers',
		tab: 'collaboration',
		section: 'sharedProjects',
		label: () => m.prefs_cloud_servers(),
		note: () => m.prefs_cloud_servers_note(),
		shown: () => isDesktop() && settings.current.cloudEnabled !== false
	},
	{
		id: 'cloud-add-server',
		tab: 'collaboration',
		section: 'sharedProjects',
		label: () => m.prefs_cloud_add_server(),
		note: () => m.prefs_cloud_add_server_note(),
		shown: () => isDesktop() && settings.current.cloudEnabled !== false
	}
] as const satisfies readonly PrefsRowDef[];
