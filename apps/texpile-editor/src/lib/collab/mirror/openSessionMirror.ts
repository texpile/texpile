import { collabGuest } from '../guestStore.svelte';
import { activeSessionMirror } from './activeSessionMirror.svelte';
import { mirrorDownloads } from '$lib/mirror/mirrorDownloads.svelte';
import { openFolderInWindow } from '$lib/workspace/openWorkspace';
import { removeRecentFolder } from '$lib/workspace/workspaceStore';

const NAME_WAIT_MS = 4000;
const FALLBACK_NAME = 'Session';

async function untilNamed(): Promise<void> {
	for (let waited = 0; waited < NAME_WAIT_MS && !collabGuest.folderName; waited += 50) {
		// a host from before the name has files and nothing else to say
		if (waited >= 1000 && collabGuest.files.length) return;
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
}

/** a new folder for the joined session, opened as any folder is but left out of Recent; false when another window holds it */
export async function openSessionMirror(): Promise<boolean> {
	const native = window.texpileMirror;
	if (!native) throw new Error('network');
	await untilNamed();
	const folder = await native.sessionFolder(collabGuest.link.code, collabGuest.folderName || FALLBACK_NAME);
	mirrorDownloads.pending = new Set(collabGuest.files.filter((f) => f.kind === 'binary').map((f) => f.rel));
	const opened = (await openFolderInWindow(folder, undefined, activeSessionMirror.nextFill())) === 'opened';
	removeRecentFolder(folder);
	return opened;
}
