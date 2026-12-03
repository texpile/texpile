// the host's main file and folder snippets, which a session mirror folder takes in because .texpile/ is not mirrored
import { untrack } from 'svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { reloadSnippets } from '$lib/editor/snippets/file/snippetLoader';
import { fileService } from '$lib/files/service/fileService';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { joinPath } from '$lib/workspace/fileSystem';
import { ensureTexpileIgnore, texpilePath } from '$lib/workspace/texpileDir';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import type { WorkspaceMirrorDeps } from './mirrorFolderSide';

export function attachSessionSettings(d: WorkspaceMirrorDeps): void {
	let appliedMain = '';
	$effect(() => {
		const root = mirrorStatus.kind === 'session' ? workspaceRoot.current : null;
		const rel = collabGuest.hostMainFile;
		if (!root || !rel || appliedMain === `${root}\n${rel}`) return;
		untrack(() => {
			appliedMain = `${root}\n${rel}`;
			void d.files().applyMainFile(joinPath(root, rel));
		});
	});

	let wrote: string | null = null;
	$effect(() => {
		const root = mirrorStatus.kind === 'session' ? workspaceRoot.current : null;
		const text = collabGuest.folderSnippets;
		if (!root || text === wrote) return;
		untrack(() => {
			const path = texpilePath(root, 'snippets.json');
			if (!path) return;
			const previous = wrote;
			wrote = text;
			void (async () => {
				if (text !== null) {
					await ensureTexpileIgnore(root);
					await fileService.writeText(path, text);
				} else if (previous !== null) await fileService.remove(path).catch(() => {});
				await reloadSnippets(root);
			})();
		});
	});
}
