import { fileService } from '$lib/files/service/fileService';
import { dirname, joinPath } from '$lib/workspace/fileSystem';

/** the folders a path was in, deepest first, that its leaving emptied: a guest's delete or move leaves none behind */
async function pruneEmptyFolders(root: string, rel: string): Promise<void> {
	const parts = rel.split('/').slice(0, -1);
	for (let n = parts.length; n > 0; n--) {
		const folder = joinPath(root, parts.slice(0, n).join('/'));
		const children = await fileService.scanTree(folder).catch(() => null);
		if (!children || children.length) return;
		await fileService.trash(folder, root);
	}
}

export async function trashForGuest(root: string, rel: string): Promise<void> {
	await fileService.trash(joinPath(root, rel), root);
	await pruneEmptyFolders(root, rel);
}

/** the folder the file goes into is made first */
export async function renameForGuest(root: string, from: string, to: string): Promise<void> {
	await fileService.create(dirname(joinPath(root, to)), 'dir');
	await fileService.rename(joinPath(root, from), joinPath(root, to));
	await pruneEmptyFolders(root, from);
}
