import type { TextBuffers } from '$lib/buffers/textBuffers';
import type { MirrorWorkspace } from '$lib/mirror/bidirectionalFsMirror';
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
): Pick<MirrorWorkspace, 'root' | 'buffers' | 'followMove' | 'refreshTree' | 'buildOutput'> {
	return {
		root,
		buffers,
		followMove: (from, to) => d.files().treeOps.followMove(from, to),
		refreshTree: () => void d.files().refreshTree(),
		buildOutput: (rel) => {
			const pdf = d.pdf();
			return !!pdf && relativeInside(root, pdf)?.replace(/\\/g, '/') === rel;
		}
	};
}

/** a mirror that is offline, or whose server keeps no comments, takes no new ones */
export function lockComments(d: WorkspaceMirrorDeps, on: boolean): void {
	const { store } = d.comments();
	store.locked = on;
}
