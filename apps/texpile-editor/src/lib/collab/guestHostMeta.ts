import type * as Y from 'yjs';
import type { SharedCompileIntel } from './editSession';
import { isSafeRel } from './protocol';
import { manifestOf, metaOf, type ManifestEntry } from './session';

export type GuestHostMeta = {
	typstPreviewOffered: boolean;
	mainFile: string | null;
	compiling: boolean;
	pdfRev: number;
	pdfName: string;
	compileIntel?: SharedCompileIntel;
	folderSnippets: string | null;
	folderName: string;
	hashesOffered: boolean;
};

export function readHostMeta(doc: Y.Doc): GuestHostMeta {
	const meta = metaOf(doc);
	const main = meta.get('mainFile');
	const intel = meta.get('compileIntel');
	const snippets = meta.get('folderSnippets');
	const folder = meta.get('folderName');
	let compileIntel: SharedCompileIntel | undefined;
	if (typeof intel === 'string') {
		try {
			compileIntel = JSON.parse(intel) as SharedCompileIntel;
		} catch {
			/* a malformed payload just means no shared numbers */
		}
	}
	return {
		typstPreviewOffered: Number(meta.get('typstPreview') ?? 0) === 1,
		mainFile: typeof main === 'string' && main && isSafeRel(main) ? main : null,
		compiling: Number(meta.get('compiling') ?? 0) === 1,
		pdfRev: Number(meta.get('pdfRev') ?? 0),
		pdfName: String(meta.get('pdfName') ?? ''),
		compileIntel,
		folderSnippets: typeof snippets === 'string' && snippets ? snippets : null,
		folderName: typeof folder === 'string' ? folder : '',
		hashesOffered: Number(meta.get('hashes') ?? 0) === 1
	};
}

export function liveManifestEntries(doc: Y.Doc): [string, ManifestEntry][] {
	return [...manifestOf(doc).entries()].filter(([, e]) => !(e as ManifestEntry).gone) as [string, ManifestEntry][];
}
