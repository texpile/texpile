import { relativeInside, type TreeEntry } from '$lib/workspace/fileSystem';
import { isMirrored, signsOfBuiltPdf } from './mirrorFilter';
import type { SharedPaths } from './sharedPathsReport';

export type FolderSharing = SharedPaths & { root: string; buildOutput(rel: string): boolean };

/** the tree's paths that stay on this computer; a folder is one when everything in it is */
export function unsharedFiles(tree: readonly TreeEntry[], sharing: FolderSharing): Set<string> {
	const { root, paths, refused, readOnly, buildOutput } = sharing;
	const rels = new Map<TreeEntry, string>();
	const unshared = new Set<string>();

	function list(entries: readonly TreeEntry[]): void {
		for (const entry of entries) {
			rels.set(entry, relativeInside(root, entry.path)?.replace(/\\/g, '/') ?? '');
			if (entry.children) list(entry.children);
		}
	}
	list(tree);
	const onDisk = new Set(rels.values());

	function staysHere(rel: string): boolean {
		const known = paths.has(rel);
		if (!isMirrored(rel, known, buildOutput)) return true;
		return !known && (readOnly || refused.has(rel) || signsOfBuiltPdf(rel).some((sign) => onDisk.has(sign)));
	}

	function mark(entries: readonly TreeEntry[]): boolean {
		let all = true;
		for (const entry of entries) {
			if (entry.children?.length ? mark(entry.children) : staysHere(rels.get(entry)!)) unshared.add(entry.path);
			else all = false;
		}
		return all;
	}
	mark(tree);
	return unshared;
}
