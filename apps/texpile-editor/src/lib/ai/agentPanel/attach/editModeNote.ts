import { suggesting, viewing } from '$lib/comments/activeSuggestions.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { fileMode } from '$lib/workspace/fileMode.svelte';

type EditModeName = 'editing' | 'suggesting' | 'viewing';

// Viewing locks nothing on disk, so an agent hears of it with every message sent while it is on (Louis, 2026-12-06)
const NOTES: Record<EditModeName, string> = {
	viewing: 'Texpile is in Viewing mode. Texpile does not block file edits, so edit no file unless the user confirms.',
	suggesting:
		'Texpile is in Suggesting mode. Texpile records every file edit as a suggestion, so edit with your own file tools. suggest_edit is not needed.',
	editing: 'Edit mode is now Editing. File edits apply as written.'
};
const SUGGESTING_UNTRACKED =
	'Texpile is in Suggesting mode. This window records no suggestions, so a file edit applies directly. Ask the user before editing.';

/** in Suggesting, a change to a file from any program lands as a suggestion: the host records a guest's, Overleaf tracks a mirror's */
export function fileEditsTracked(): boolean {
	if (!suggesting.current || fileMode.current) return false;
	if (collabGuest.joined || mirrorStatus.kind === 'session') return collabGuest.hostRecords;
	return !mirrorStatus.noReview;
}

export function currentEditMode(): EditModeName {
	return viewing.current ? 'viewing' : suggesting.current ? 'suggesting' : 'editing';
}

let lastSent: EditModeName = 'editing';

/** the mode on every message outside Editing, and once on the way back to it */
export function editModeBlocks(): unknown[] {
	const mode = currentEditMode();
	const changed = mode !== lastSent;
	lastSent = mode;
	if (mode === 'editing' && !changed) return [];
	const text = mode === 'suggesting' && !fileEditsTracked() ? SUGGESTING_UNTRACKED : NOTES[mode];
	return [{ type: 'resource', resource: { uri: 'texpile://edit-mode', mimeType: 'text/plain', text } }];
}
