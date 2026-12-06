import { MAX_HASHED_BYTES } from '../sharedFiles';
import { isMirrored } from '$lib/mirror/mirrorFilter';
import type { RemoteChange, RemoteEntry } from '$lib/mirror/mirrorRemote';

/** the part of a manifest listing the mirror reads */
export type SessionFile = { rel: string; kind: 'text' | 'binary'; size: number; text: string; rev: number; hash?: string };

type EntryKind = 't' | 'b' | 'd';

// ids end up in file names under .texpile/mirror, so they carry no separator or case collision
export function sessionEntryId(kind: EntryKind, name: string): string {
	let binary = '';
	for (const byte of new TextEncoder().encode(name)) binary += String.fromCharCode(byte);
	return kind + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// a PDF named for a source in its folder or the folder above, or for the sidecars of a compile, is the host's compile output
function isBuiltPdf(rel: string, paths: Set<string>): boolean {
	if (!/\.pdf$/i.test(rel)) return false;
	const folders = rel.slice(0, -4).split('/');
	const name = folders.pop()!;
	function stemIn(dirs: string[]): string {
		return [...dirs, name].join('/');
	}
	const sources = ['tex', 'typ', 'md'];
	if (
		sources.some(
			(ext) => paths.has(`${stemIn(folders)}.${ext}`) || (folders.length > 0 && paths.has(`${stemIn(folders.slice(0, -1))}.${ext}`))
		)
	)
		return true;
	return ['aux', 'log', 'synctex.gz'].some((ext) => paths.has(`${stemIn(folders)}.${ext}`));
}

function directoriesOf(rel: string): string[] {
	const dirs: string[] = [];
	for (let cut = rel.indexOf('/'); cut !== -1; cut = rel.indexOf('/', cut + 1)) dirs.push(rel.slice(0, cut));
	return dirs;
}

/** a binary the host lists before it has hashed it */
export function awaitsHash(file: SessionFile, hashesOffered: boolean): boolean {
	return file.kind === 'binary' && hashesOffered && file.hash === undefined && file.size <= MAX_HASHED_BYTES;
}

export function entryOfFile(file: SessionFile, hash: string | undefined = file.hash): RemoteEntry {
	if (file.kind === 'text') return { id: sessionEntryId('t', file.text), kind: 'doc', path: file.rel };
	const hashed = !!hash && hash !== '-';
	// a host that gives no hash shows a changed file as a new entry, by its revision
	return {
		id: sessionEntryId('b', hashed ? file.rel : `${file.rel}@${file.rev}`),
		kind: 'file',
		path: file.rel,
		...(hashed ? { hash } : {})
	};
}

/** the session's files as the mirror sees them: its text files as docs, the rest as files, and the folders they sit in;
 *  `known` is the hash this window itself gave a file the host has not hashed yet */
export function entriesOfSession(
	files: readonly SessionFile[],
	emptyFolders: Iterable<string>,
	hashesOffered: boolean,
	known: (file: SessionFile) => string | undefined = () => undefined
): RemoteEntry[] {
	const paths = new Set(files.map((f) => f.rel));
	const entries: RemoteEntry[] = [];
	const folders = new Set<string>();
	for (const f of files) {
		if (!isMirrored(f.rel, false) || isBuiltPdf(f.rel, paths)) continue;
		const hash = f.hash ?? known(f);
		// a file shows once it is hashed, so what the mirror records can be compared later
		if (hash === undefined && awaitsHash(f, hashesOffered)) continue;
		for (const dir of directoriesOf(f.rel)) folders.add(dir);
		entries.push(entryOfFile(f, hash));
	}
	for (const dir of emptyFolders) {
		folders.add(dir);
		for (const parent of directoriesOf(dir)) folders.add(parent);
	}
	for (const dir of folders) entries.push({ id: sessionEntryId('d', dir), kind: 'folder', path: dir });
	return entries;
}

function depthOf(path: string): number {
	return path.split('/').length;
}

/** what turned the entries `before` into `after`, in an order a folder can follow: new folders first, old ones last */
export function changesBetween(before: readonly RemoteEntry[], after: readonly RemoteEntry[]): RemoteChange[] {
	const was = new Map(before.map((entry) => [entry.id, entry]));
	const now = new Map(after.map((entry) => [entry.id, entry]));
	const newFolders: RemoteChange[] = [];
	const moved: RemoteChange[] = [];
	const added: RemoteChange[] = [];
	const removed: RemoteChange[] = [];
	const oldFolders: RemoteChange[] = [];
	for (const entry of after) {
		const old = was.get(entry.id);
		if (!old) (entry.kind === 'folder' ? newFolders : added).push({ type: 'added', entry });
		else if (old.path !== entry.path) moved.push({ type: 'moved', entry, from: old.path });
		else if (old.hash !== entry.hash) {
			removed.push({ type: 'removed', entry: old });
			added.push({ type: 'added', entry });
		}
	}
	for (const entry of before) if (!now.has(entry.id)) (entry.kind === 'folder' ? oldFolders : removed).push({ type: 'removed', entry });
	newFolders.sort((a, b) => depthOf(a.entry.path) - depthOf(b.entry.path));
	oldFolders.sort((a, b) => depthOf(b.entry.path) - depthOf(a.entry.path));
	return [...newFolders, ...moved, ...added, ...removed, ...oldFolders];
}
