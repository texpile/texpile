// a session's folder kept in its doc alone, with no disk: a shared project's room and the browser demo
import type * as Y from 'yjs';
import { freeTextName, manifestOf, textEntry, textName, type ManifestEntry } from './session';
import { MAX_BINARY_BYTES, MAX_SHARED_TEXT_BYTES, SEED_ORIGIN, decodeIfText, isGeneratedArtifact, isShared } from './sharedFiles';
import { isSafeRel } from './protocol';
import { toLf } from '$lib/workspace/edits/lineEndings';

/** where the bytes of the files that are not text are kept, by hash */
export type BlobStore = { writeBlob(bytes: Uint8Array): Promise<string>; readBlob(hash: string): Promise<Uint8Array> };

/** a path a guest may write, move or delete */
export function isDocPath(rel: string): boolean {
	return isSafeRel(rel) && isShared(rel);
}

function asText(rel: string, bytes: Uint8Array): string | null {
	if (isGeneratedArtifact(rel) || bytes.byteLength > MAX_SHARED_TEXT_BYTES) return null;
	const raw = decodeIfText(bytes);
	return raw === null ? null : toLf(raw);
}

function liveUnder(manifest: Y.Map<ManifestEntry>, rel: string): [string, ManifestEntry][] {
	return [...manifest.entries()].filter(([path, e]) => !e.gone && (path === rel || path.startsWith(rel + '/')));
}

function takenNames(manifest: Y.Map<ManifestEntry>): Set<string> {
	const names = new Set<string>();
	for (const [path, e] of manifest.entries()) if (e.kind === 'text') names.add(e.text ?? textName(path));
	return names;
}

// the smallest edit from one text to the other, so a guest's caret and the history keep what did not change
function replaceText(t: Y.Text, next: string): void {
	const prev = t.toString();
	let start = 0;
	while (start < prev.length && start < next.length && prev[start] === next[start]) start++;
	let end = 0;
	while (end < prev.length - start && end < next.length - start && prev[prev.length - 1 - end] === next[next.length - 1 - end]) end++;
	if (prev.length - start - end > 0) t.delete(start, prev.length - start - end);
	if (next.length - start - end > 0) t.insert(start, next.slice(start, next.length - end));
}

/** write one file into the folder: text into its Y.Text, anything else into the store as a blob */
export async function writeDocFile(doc: Y.Doc, store: BlobStore, rel: string, bytes: Uint8Array): Promise<boolean> {
	if (!isDocPath(rel)) return false;
	const manifest = manifestOf(doc);
	const text = asText(rel, bytes);
	const existing = manifest.get(rel);
	if (text !== null) {
		doc.transact(() => {
			if (existing && !existing.gone && existing.kind === 'text') {
				replaceText(doc.getText(existing.text ?? textName(rel)), text);
				manifest.set(rel, { ...existing, size: bytes.byteLength });
				return;
			}
			const name = freeTextName(rel, takenNames(manifest));
			const t = doc.getText(name);
			if (t.length > 0) t.delete(0, t.length);
			t.insert(0, text);
			manifest.set(rel, textEntry(rel, name, bytes.byteLength));
		}, SEED_ORIGIN);
		return true;
	}
	if (bytes.byteLength > MAX_BINARY_BYTES) return false;
	const hash = await store.writeBlob(bytes);
	const rev = Math.max(Date.now(), (existing?.rev ?? 0) + 1);
	doc.transact(() => manifest.set(rel, { kind: 'binary', size: bytes.byteLength, rev, hash }), SEED_ORIGIN);
	return true;
}

/** a guest's delete, of a file or a whole folder */
export function deleteDocPath(doc: Y.Doc, rel: string): void {
	if (!isDocPath(rel)) return;
	const manifest = manifestOf(doc);
	doc.transact(() => {
		for (const [path, entry] of liveUnder(manifest, rel)) {
			if (entry.kind === 'text') {
				const t = doc.getText(entry.text ?? textName(path));
				if (t.length > 0) t.delete(0, t.length);
			}
			manifest.set(path, { ...entry, gone: true });
		}
	}, SEED_ORIGIN);
}

/** a guest's rename, of a file or a whole folder; refused onto a path that is taken */
export function moveDocPath(doc: Y.Doc, from: string, to: string): boolean {
	if (!isDocPath(from) || !isDocPath(to) || from === to || to.startsWith(from + '/')) return false;
	const manifest = manifestOf(doc);
	const moving = liveUnder(manifest, from);
	if (!moving.length || liveUnder(manifest, to).length) return false;
	doc.transact(() => {
		for (const [path, entry] of moving) {
			const next = to + path.slice(from.length);
			manifest.set(next, entry.kind === 'text' ? textEntry(next, entry.text ?? textName(path), entry.size) : entry);
			manifest.set(path, { ...entry, gone: true, movedTo: next });
		}
	}, SEED_ORIGIN);
	return true;
}

/** the bytes a guest asked for: a binary's from the store, a text's as it reads now */
export async function readDocFile(doc: Y.Doc, store: BlobStore, rel: string): Promise<{ bytes: Uint8Array; rev: number } | null> {
	const entry = manifestOf(doc).get(rel);
	if (!entry || entry.gone) return null;
	if (entry.kind === 'text') return { bytes: new TextEncoder().encode(doc.getText(entry.text ?? textName(rel)).toString()), rev: 0 };
	if (!entry.hash) return null;
	return { bytes: await store.readBlob(entry.hash), rev: Number(entry.rev ?? 0) };
}
