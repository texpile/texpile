import { basename } from '$lib/workspace/fileSystem';
import { collabGuest } from './guestStore.svelte';
import { GUEST_ROOT } from './sessionProvider';

/** the open folder's name; a browser guest has no folder and shows the shared one's */
export function shownFolderName(root: string): string {
	return (root === GUEST_ROOT && collabGuest.folderName) || basename(root);
}
