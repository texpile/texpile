import { relativeTo } from '$lib/workspace/fileSystem';

type SplitPath = { path: string; folders: string[] };

// folders inside the open folder, so a hint never names one above it; a file from elsewhere keeps its own path
function splitPath(path: string, root: string | null): SplitPath & { name: string } {
	const within = root ? relativeTo(root, path) : path;
	const segments = within.split(/[\\/]/).filter(Boolean);
	return { path, name: segments.at(-1) ?? path, folders: segments.slice(0, -1) };
}

/** the fewest trailing folders that set each path apart from the others */
function shortestFolderSuffixes(group: SplitPath[]): Map<string, string> {
	const deepest = Math.max(...group.map((p) => p.folders.length));
	let depth = 1;
	function suffix(p: SplitPath): string {
		return p.folders.slice(-depth).join('/');
	}
	while (depth < deepest && new Set(group.map(suffix)).size < group.length) depth++;
	return new Map(group.map((p) => [p.path, p.folders.length > depth ? `…/${suffix(p)}` : suffix(p)]));
}

/** for each open path whose file name another tab shares, the folders to show after its name, as `…/chapters` */
export function tabFolderHints(paths: string[], root: string | null = null): Map<string, string> {
	const byName = new Map<string, SplitPath[]>();
	for (const path of new Set(paths)) {
		const split = splitPath(path, root);
		byName.set(split.name, [...(byName.get(split.name) ?? []), split]);
	}
	const hints = new Map<string, string>();
	for (const group of byName.values()) {
		if (group.length > 1) for (const [path, hint] of shortestFolderSuffixes(group)) hints.set(path, hint);
	}
	return hints;
}
