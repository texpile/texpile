import type { ProjectFiles } from '$lib/browserTex/warmTex';
import { projectFiles } from '$lib/collab/compile/browserCompile.svelte';

/** the shared folder without the picture's own file */
export async function filesBeside(path: string): Promise<ProjectFiles> {
	const { [path]: _own, ...files } = await projectFiles();
	return files;
}

export function sameFiles(a: ProjectFiles, b: ProjectFiles): boolean {
	const names = Object.keys(a);
	return (
		names.length === Object.keys(b).length &&
		names.every((name) => (typeof a[name] === 'string' ? a[name] === b[name] : a[name].length === b[name]?.length))
	);
}
