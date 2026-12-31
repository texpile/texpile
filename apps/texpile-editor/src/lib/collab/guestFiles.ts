import type * as Y from 'yjs';
import { isSafeRel } from './protocol';
import { locksOf, manifestOf, textName, type ManifestEntry } from './session';

export type GuestFile = {
	rel: string;
	kind: 'text' | 'binary';
	locked: boolean;
	size: number;
	/** the name the file's text has in the session's doc, which a move keeps */
	text: string;
	rev: number;
	hash?: string;
};

export function liveManifestEntries(doc: Y.Doc): [string, ManifestEntry][] {
	return [...manifestOf(doc).entries()].filter(([rel, e]) => !(e as ManifestEntry).gone && isSafeRel(rel)) as [string, ManifestEntry][];
}

const collator = new Intl.Collator();

function depth(rel: string): number {
	return rel.split('/').length;
}

/** the session's files in the order a folder on disk is scanned, so a guest opens on the same file as the host */
export function guestFilesOf(doc: Y.Doc): GuestFile[] {
	const locks = locksOf(doc);
	return liveManifestEntries(doc)
		.map(([rel, e]) => ({
			rel,
			kind: e.kind,
			locked: locks.has(rel),
			size: e.size,
			text: e.text ?? textName(rel),
			rev: e.rev ?? 0,
			hash: e.hash
		}))
		.sort((a, b) => depth(a.rel) - depth(b.rel) || collator.compare(a.rel, b.rel));
}
