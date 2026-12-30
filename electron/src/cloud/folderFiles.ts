import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ignoredIn } from '../git/ignoredFiles';

export type FolderFile = { path: string; bytes: Uint8Array<ArrayBuffer> };
// GitHub's own limit for one file, and a self-hosted server's
const MAX_FILE_BYTES = 100 * 1024 * 1024;

/** `rels`: the folder's files the window chose, forward slashes; without what .gitignore leaves out, read one at a time */
export async function* folderFiles(root: string, rels: string[]): AsyncGenerator<FolderFile> {
	const ignored = await ignoredIn(root);
	for (const rel of rels) {
		if (rel.split('/').includes('..') || ignored(rel)) continue;
		const abs = join(root, rel);
		if ((await stat(abs)).size <= MAX_FILE_BYTES) yield { path: rel, bytes: await readFile(abs) };
	}
}
