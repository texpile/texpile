// the page is the demo's host, so the visitor's choice of main file goes where a host shares its own
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { metaOf } from '$lib/collab/session';
import { mainFile } from '$lib/workspace/workspaceStore';

/** until the visitor chooses a main file, the preview follows the document opened last: the folder holds several */
export const demoMain = $state<{ chosen: boolean; opened: string | null }>({ chosen: false, opened: null });

export function toggleDemoMainFile(path: string): void {
	const doc = collabGuest.sessionDoc;
	if (!doc) return;
	demoMain.chosen = mainFile.current !== path;
	if (demoMain.chosen) metaOf(doc).set('mainFile', path);
	else metaOf(doc).delete('mainFile');
}
