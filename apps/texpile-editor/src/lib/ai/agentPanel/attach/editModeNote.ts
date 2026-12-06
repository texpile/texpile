import { suggesting, viewing } from '$lib/comments/activeSuggestions.svelte';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { fileMode } from '$lib/workspace/fileMode.svelte';

// Viewing locks nothing on disk, so an agent hears of it with every message sent while it is on (Louis, 2026-12-06)
const VIEWING_NOTE =
	'The user is currently in view-only mode. Texpile will not lock file access, so ask the user first before modifying any file.';
const SUGGESTING_NOTE = 'Texpile is currently in suggesting mode, which tracks changes to files directly and adds them as suggestions.';

function suggestsOutsideEdits(): boolean {
	return suggesting.current && !fileMode.current && !mirrorStatus.kind;
}

export function editModeBlocks(): unknown[] {
	const text = viewing.current ? VIEWING_NOTE : suggestsOutsideEdits() ? SUGGESTING_NOTE : null;
	if (!text) return [];
	return [{ type: 'resource', resource: { uri: 'texpile://edit-mode', mimeType: 'text/plain', text } }];
}
