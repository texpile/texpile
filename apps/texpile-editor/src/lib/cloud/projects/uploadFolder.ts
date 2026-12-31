// Upload this folder: the files the file tree shows, minus compile scratch, and the parts of .texpile/ a project shares.
// The main process reads them: the window reads only the folders it has open
import { fileService } from '$lib/files/service/fileService';
import { basename, joinPath, relativeTo, type TreeEntry } from '$lib/workspace/fileSystem';
import { isBuildArtifact } from '$lib/workspace/buildArtifacts';
import { CloudApiError, type CloudProject } from '../cloudApi';
import { cloudBridge, type CloudUploadResult } from '../cloudBridge';

const SHARED_TEXPILE_FILES = ['.texpile/.gitignore', '.texpile/comments.jsonl', '.texpile/config.json', '.texpile/snippets.json'];

/** the repo name GitHub would make of the folder's name */
export function repoNameOf(folder: string): string {
	return (
		basename(folder)
			.replace(/[^A-Za-z0-9._-]+/g, '-')
			.replace(/^[-.]+|-+$/g, '') || 'paper'
	);
}

async function uploadList(root: string): Promise<string[]> {
	const out: string[] = [];
	function walk(entries: TreeEntry[]) {
		for (const e of entries) {
			if (e.type === 'dir') walk(e.children ?? []);
			else out.push(relativeTo(root, e.path).replace(/\\/g, '/'));
		}
	}
	walk(await fileService.scanTree(root));
	for (const rel of SHARED_TEXPILE_FILES) if (await fileService.exists(joinPath(root, rel))) out.push(rel);
	return out.filter((rel) => !isBuildArtifact(rel));
}

/** the folder as a new private repo, which is not a project yet */
export async function uploadFolderToGithub(root: string): Promise<CloudUploadResult> {
	const bridge = cloudBridge();
	if (!bridge) return { ok: false, failure: 'other' };
	return bridge.upload(repoNameOf(root), root, await uploadList(root));
}

/** a project on a self-hosted server, named as the folder */
export async function uploadFolderToServer(root: string, server: string): Promise<CloudProject> {
	const made = await cloudBridge()!.serverUpload(server, basename(root), root, await uploadList(root));
	if (!made.ok) throw new CloudApiError(made.status, made.status ? made.error : 'offline', server);
	return { ...(made.project as CloudProject), server };
}
