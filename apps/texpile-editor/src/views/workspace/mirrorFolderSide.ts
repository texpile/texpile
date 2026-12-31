import type { TextBuffers } from '$lib/buffers/textBuffers';
import type { MirrorWorkspace } from '$lib/mirror/bidirectionalFsMirror';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import type { CommentsController } from '$lib/workspace/commentsController.svelte';
import { relativeInside } from '$lib/workspace/fileSystem';
import type { WorkspaceFiles } from './workspaceFiles.svelte';

export type WorkspaceMirrorDeps = {
	guest(): boolean;
	files(): WorkspaceFiles;
	comments(): CommentsController;
	pdf(): string | null;
};

/** what a mirror needs of the open folder, whatever it mirrors */
export function mirrorFolderSide(
	d: WorkspaceMirrorDeps,
	root: string,
	buffers: TextBuffers
): Pick<MirrorWorkspace, 'root' | 'buffers' | 'followMove' | 'refreshTree' | 'buildOutput' | 'onSharedPaths'> {
	function buildOutput(rel: string): boolean {
		const pdf = d.pdf();
		return !!pdf && relativeInside(root, pdf)?.replace(/\\/g, '/') === rel;
	}
	return {
		root,
		buffers,
		followMove: (from, to) => d.files().treeOps.followMove(from, to),
		refreshTree: () => void d.files().refreshTree(),
		buildOutput,
		onSharedPaths: (shared) => (mirrorStatus.sharing = shared && { ...shared, root, buildOutput })
	};
}

/** a mirror that is offline, or whose server keeps no comments, takes no new ones */
export function lockComments(d: WorkspaceMirrorDeps, on: boolean): void {
	const { store } = d.comments();
	store.locked = on;
}
