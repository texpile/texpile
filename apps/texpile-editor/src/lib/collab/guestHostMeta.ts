import type * as Y from 'yjs';
import type { SharedCompileIntel } from './editSession';
import { isSafeRel } from './protocol';
import { metaOf } from './session';
import { decodeParseContext, type SharedParseContext } from './parse/parseContext';
import { DEFAULT_COMPILE_COMMAND } from '$lib/settings';
import { detectEngine } from '$lib/workspace/compileCommand';

/** what `.texpile/config.json` compiles each format with */
export type FolderCommands = { latex?: string; typst?: string };

export type GuestHostMeta = {
	typstPreviewOffered: boolean;
	mainFile: string | null;
	compiling: boolean;
	pdfRev: number;
	pdfName: string;
	compileIntel?: SharedCompileIntel;
	folderSnippets: string | null;
	/** a shared project's; a host runs its own */
	folderCommands: FolderCommands;
	parseContext: SharedParseContext | null;
	folderName: string;
	hashesOffered: boolean;
	/** a shared project: the server keeps the folder and compiles nothing */
	cloud: boolean;
};

function decodeCommands(raw: unknown): FolderCommands {
	if (typeof raw !== 'string' || !raw) return {};
	try {
		const { latex, typst } = JSON.parse(raw) as Record<string, unknown>;
		return { ...(typeof latex === 'string' ? { latex } : {}), ...(typeof typst === 'string' ? { typst } : {}) };
	} catch {
		return {};
	}
}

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
	const folderCommands = decodeCommands(meta.get('compileCommands'));
	const cloud = Number(meta.get('cloud') ?? 0) === 1;
	const ownContext = cloud ? { macros: '', engine: detectEngine(folderCommands.latex ?? DEFAULT_COMPILE_COMMAND) } : null;
	return {
		typstPreviewOffered: Number(meta.get('typstPreview') ?? 0) === 1,
		mainFile: typeof main === 'string' && main && isSafeRel(main) ? main : null,
		compiling: Number(meta.get('compiling') ?? 0) === 1,
		pdfRev: Number(meta.get('pdfRev') ?? 0),
		pdfName: String(meta.get('pdfName') ?? ''),
		compileIntel,
		folderSnippets: typeof snippets === 'string' && snippets ? snippets : null,
		folderCommands,
		parseContext: decodeParseContext(meta.get('parseContext')) ?? ownContext,
		folderName: typeof folder === 'string' ? folder : '',
		hashesOffered: Number(meta.get('hashes') ?? 0) === 1,
		cloud
	};
}
