import { workspaceRoot } from '$lib/workspace/workspaceStore';

const stopping = new Map<string, Promise<unknown>[]>();

/** the folder of a mirror is deleted once its window has left it; a folder the main process does not know is left alone */
export async function disposeWhenLeft(root: string, stopped?: Promise<unknown>): Promise<void> {
	if (stopped) stopping.set(root, [...(stopping.get(root) ?? []), stopped]);
	// the Overleaf and the session cleanup run one after the other: look once both have
	await Promise.resolve();
	await Promise.all(stopping.get(root) ?? []);
	if (workspaceRoot.current !== root) await window.texpileMirror?.disposeFolder(root);
}

/** what a killed app left under temp/ */
export function sweepTempFolders(): void {
	void window.texpileMirror?.sweep().catch(() => {});
}
