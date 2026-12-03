import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { navigate } from '$lib/router.svelte';

/** the session is over for this window: its folder is deleted */
export async function finishSessionFolder(root: string, stopMirror: () => Promise<void>): Promise<void> {
	await stopMirror();
	await window.texpileMirror?.disposeFolder(root);
	if (workspaceRoot.current === root) {
		workspaceRoot.current = null;
		navigate('/');
	}
}
