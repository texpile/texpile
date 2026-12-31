import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { navigate } from '$lib/router.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';

/** the session is over for this window: its folder is deleted */
export async function finishSessionFolder(root: string, stopMirror: () => Promise<void>): Promise<void> {
	const rejected = collabGuest.joinError;
	await stopMirror();
	await window.texpileMirror?.disposeFolder(root);
	if (workspaceRoot.current === root) {
		workspaceRoot.current = null;
		// a removed link or a paused project says why on the join form
		collabGuest.joinError = rejected;
		navigate(rejected ? '/session' : '/');
	}
}
