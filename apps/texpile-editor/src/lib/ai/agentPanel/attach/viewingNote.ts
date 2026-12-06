import { viewing } from '$lib/comments/activeSuggestions.svelte';

// Viewing locks nothing on disk, so an agent hears of it with every message sent while it is on (Louis, 2026-12-06)
const VIEWING_NOTE =
	'The user is currently in view-only mode. Texpile will not lock file access, so ask the user first before modifying any file.';

export function viewingBlocks(): unknown[] {
	if (!viewing.current) return [];
	return [{ type: 'resource', resource: { uri: 'texpile://edit-mode', mimeType: 'text/plain', text: VIEWING_NOTE } }];
}
