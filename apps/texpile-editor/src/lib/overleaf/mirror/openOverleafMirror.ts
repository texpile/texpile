import { mirrorDownloads } from '$lib/mirror/mirrorDownloads.svelte';
import { openFolderInWindow } from '$lib/workspace/openWorkspace';
import { removeRecentFolder } from '$lib/workspace/workspaceStore';
import type { OverleafProjectSummary } from '../native/overleafTypes';
import { downloadOverleafProject } from './overleafDownload';

/** the project downloaded into a new folder on this computer, opened as any folder is but left out of Recent */
export async function openOverleafMirror(project: OverleafProjectSummary): Promise<void> {
	const native = window.texpileOverleaf;
	if (!native) throw new Error('network');
	if (!(await native.account())) throw new Error('signed-out');
	const folder = await native.mirrorFolder(project.id, project.name);
	const coming = await downloadOverleafProject(project.id, folder);
	// the folder opens before these arrive: they read as on their way from the first paint
	mirrorDownloads.pending = new Set(coming);
	const outcome = await openFolderInWindow(folder);
	removeRecentFolder(folder);
	if (outcome === 'missing') throw new Error('not-found');
}
