// client-side file access, all through the Electron bridge (window.texpileNative):
// data ops over fs:* IPC, raw file bytes over the texfile:// protocol. no browser transport.
import type { SourceEncoding, SourceRead } from './sourceEncoding';
import { browser } from '$lib/runtime';
import { fileIdentityKey, isFileInside, isSameFile, pathBelow } from '$lib/files/identity/fileUris';
import type { GitStatusResult, GitShowResult, GitOpResult, GitLogResult, GitChangesResult, GitPushResult } from './scm/git';
import type { GitBridges } from './scm/gitBridges';

export type TexFile = {
	name: string;
	path: string;
	relPath: string;
};

export type TreeEntry = {
	name: string;
	path: string;
	type: 'dir' | 'file';
	children?: TreeEntry[];
};

export type SearchFileResult = {
	file: string; // absolute path
	rel: string; // root-relative, forward-slashed
	matches: { line: number; text: string }[];
};

export type DraftPage = {
	n: number;
	// the PDF page in TeX pt, before `rotate` turns it clockwise for the reader (pdflscape's 90)
	w: number;
	h: number;
	rotate: number;
	// the walker's certification reasons for this page (comma-joined: literal, transform,
	// escape, dir); absent when every record on it is safe to paint
	unc?: string;
	records: string; // newline-delimited JSON records for this page
};
export type DraftResult =
	| {
			ok: true;
			ms: number;
			count: number;
			passes: number;
			// the files whose paragraphs the engine stamped, in id order: a line record's "sf" is a 1-based index into this
			srcFiles: string[];
			// the line \begin{document} executed at (main file), from the hook itself
			bodyLine?: number;
			marginX: number;
			marginY: number;
			pages: DraftPage[];
	  }
	| {
			ok: false;
			error: string;
			ms: number;
			log?: string;
			superseded?: true;
			found?: string;
			file?: string;
			open?: { name: string; line: number };
	  };

/** an edit's teleport (see electron/src/draft/teleport/liveDraft.ts); its pages arrive through onDraftPage */
export type TeleportResult =
	| {
			ok: true;
			ms: number;
			// pages from `from` on came from this run; past `stop` they are the ones already shown
			from?: number;
			stop?: number;
			count: number;
			srcFiles: string[];
			// a line record past `after` in file `sf`, on a page past `stop`, moves by `by`, one shift after the other
			shifts?: { sf: number; after: number; by: number }[];
	  }
	| {
			ok: false;
			reason: 'no-index' | 'preamble' | 'outside' | 'held' | 'open' | 'refused' | 'failed' | 'superseded' | 'replaced';
			detail?: string;
			ms: number;
			// a cut run's pages stay on screen, and the pages past `stop` take its source lines
			stop?: number;
			shifts?: { sf: number; after: number; by: number }[];
	  };

/** a held main thread or a timed spawn, epoch ms; see electron/src/startupStats.ts */
export type MainSpan = { label: string; at: number; ms: number };

type NativeMenuItem =
	| { separator: true }
	| { id: string; label: string; enabled?: boolean; checked?: boolean; toolTip?: string; accelerator?: string; submenu?: NativeMenuItem[] };

type TexpileNative = {
	/** answered synchronously in preload, so the first render already knows what it is opening */
	bootstrap?: { open: { kind: 'file' | 'folder'; path: string } | null; settings: Record<string, unknown> };
	openFolder: () => Promise<string | null>;
	pickFolders?: (title: string) => Promise<string[]>;
	pickFile?: (title: string) => Promise<string | null>;
	onOpenPath?: (cb: (filePath: string) => void) => () => void;
	onOpenFolder?: (cb: (root: string) => void) => () => void;
	onOpenLink?: (cb: (url: string) => void) => () => void;
	claimWorkspace?: (root: string, kind?: 'file' | 'folder') => Promise<{ ok: boolean; reason?: string }>;
	releaseWorkspace?: () => Promise<{ ok: boolean }>;
	newWindow?: () => Promise<void>;
	toggleDevTools?: () => void;
	startupMainStats?: () => Promise<{ stalls: MainSpan[]; spans: MainSpan[]; profile: string | null }>;
	reloadWorkspace?: () => void;
	openFolderNewWindow?: () => Promise<string | null>;
	claimStartupTasks?: () => Promise<boolean>;
	onBeforeClose?: (cb: () => void) => () => void;
	onWorkspaceFsChanged?: (cb: (changes: { type: 'added' | 'updated' | 'deleted'; path: string }[]) => void) => () => void;
	closeDecision?: (proceed: boolean) => void;
	setZoomFactor?: (factor: number) => Promise<number>;
	windowClose?: () => Promise<void>;
	/** where the pointer is on the screen */
	cursorScreenPoint?: () => Promise<{ x: number; y: number }>;
	installedFonts?: () => Promise<string[]>;
	setNativeAppearance?: (choice: 'light' | 'dark' | 'system') => void;
	// optional: an older preload predates the native surfaces, and the renderer draws its own
	showMessageBox?: (req: {
		kind: 'question' | 'warning';
		title?: string;
		message: string;
		detail?: string;
		buttons: string[];
		cancelId?: number;
	}) => Promise<number | null>;
	popupMenu?: (req: { items: NativeMenuItem[]; x: number; y: number }) => Promise<string | null>;
	fsScan: (root: string, exts?: string) => Promise<{ root: string; files: TexFile[] }>;
	fsRead: (path: string) => Promise<{ content: string; encoding: SourceEncoding }>;
	// optional: an older preload predates the binary probe
	fsProbe?: (path: string) => Promise<{ size: number; binary: boolean }>;
	fsWrite: (path: string, content: string) => Promise<{ ok: boolean }>;
	fsWriteBinary: (path: string, bytes: ArrayBuffer) => Promise<{ ok: boolean }>;
	// optional: an older preload predates it
	filePathOf?: (file: File) => string;
	fsTree: (root: string) => Promise<{ root: string; children: TreeEntry[] }>;
	fsTreeScan: (root: string, exts?: string) => Promise<{ root: string; children: TreeEntry[]; files: TexFile[] }>;
	fsOp: (body: Record<string, unknown>) => Promise<{ ok: boolean }>;
	fsTrash: (body: { path: string; root: string; keep?: boolean }) => Promise<{ backup: string | null; recycled: boolean; kept?: boolean }>;
	fsPurgeUndo: (root: string) => Promise<{ ok: boolean }>;
	revealItem?: (path: string) => Promise<{ ok: boolean }>;
	fsSearch: (
		root: string,
		q: string,
		regex: boolean,
		caseSensitive: boolean
	) => Promise<{ results: SearchFileResult[]; truncated: boolean; total?: number; error?: string }>;
	fsStat: (path: string) => Promise<{ exists: boolean; mtimeMs: number; size: number; isDirectory: boolean }>;
	fsRealRelative: (root: string, rel: string) => Promise<string | null>;
	fsFormatLatex: (path: string, text: string) => Promise<{ formatted: string }>;
	synctex: (body: Record<string, unknown>) => Promise<Record<string, unknown>>;
	draftCompile: (body: {
		root: string;
		mainFile: string;
		readBack: { byTex: string[]; byTools: string[] };
		rest?: boolean;
	}) => Promise<DraftResult>;
	draftTeleport?: (body: { root: string; mainFile: string; file: string; text: string; seq: number }) => Promise<TeleportResult>;
	/** the caret rests on a line the preview shows: an engine reads on to its paragraph ahead of the first key there */
	draftStage?: (body: { root: string; mainFile: string; file: string; text: string; line: number }) => Promise<unknown>;
	onDraftPage?: (cb: (ev: { root: string; seq: number; page: unknown }) => void) => () => void;
	/** where a compile is (the engine starting, a pass typesetting, the bibliography) and the files and pages TeX names */
	onDraftProgress?: (
		cb: (at: { root: string; step?: 'engine' | 'typeset' | 'bibliography'; pass?: number; notes?: string[] }) => void
	) => () => void;
	draftStop: () => Promise<{ ok: boolean }>;
	drawRender?: (body: { root: string; preamble: string; picture: string }) => Promise<unknown>;
	drawCetz?: (body: { root: string; path: string; job: string }) => Promise<unknown>;
	drawStop?: () => Promise<void>;
	drawRestart?: () => Promise<void>;
	/** Linux PRIMARY: the selection's text, and the text a middle press pastes */
	middlePastesSelection?: boolean;
	clipboardWriteSelection?: (text: string) => void;
	clipboardReadSelection?: () => Promise<string>;
	imageKeepOriginal?: (path: string) => Promise<void>;
	imageNoteWritten?: (path: string) => Promise<void>;
	imageOriginalAt?: (path: string) => Promise<number | null>;
	imageRestoreOriginal?: (path: string) => Promise<void>;
	drawFile?: (reported: string) => Promise<Uint8Array>;
	figureRead?: (name: string) => Promise<{ svg: string; mtimeMs: number } | null>;
	figureWrite?: (name: string, svg: string) => Promise<void>;
	draftSavePdf: (body: { root: string; defaultName: string; to?: string }) => Promise<{ saved: boolean; path?: string }>;
	savePdfBytes?: (body: { bytes: Uint8Array; defaultName: string; to?: string }) => Promise<{ saved: boolean; path?: string }>;
	gitStatus: (root: string) => Promise<GitStatusResult>;
	gitShow: (path: string) => Promise<GitShowResult>;
	gitInit: (dir: string) => Promise<GitOpResult>;
	gitStage: (root: string, paths: string[]) => Promise<GitOpResult>;
	gitUnstage: (root: string, paths: string[]) => Promise<GitOpResult>;
	gitDiscard: (root: string, paths: string[]) => Promise<GitOpResult>;
	gitCommit: (root: string, message: string) => Promise<GitOpResult>;
	gitIdentity: (root: string) => Promise<{ ok: true; name: string | null; email: string | null }>;
	// optional: an older preload predates the history surface, and the client degrades to no history
	gitLog?: (root: string, limit?: number) => Promise<GitLogResult>;
	gitChangesSince?: (root: string, hash: string) => Promise<GitChangesResult>;
	gitShowAt?: (path: string, ref: string) => Promise<GitShowResult>;
	gitRestore?: (root: string, hash: string, message: string) => Promise<GitOpResult & { untracked?: string[]; failure?: 'same' }>;
	gitRestoreInTheWay?: (root: string, hash: string) => Promise<GitOpResult & { files?: string[] }>;
	gitPush?: (root: string) => Promise<GitPushResult>;
} & GitBridges;

export function nativeBridge(): TexpileNative | undefined {
	if (!browser) return undefined;
	return (window as unknown as { texpileNative?: TexpileNative }).texpileNative;
}

/** the Electron bridge, or a clear error outside the desktop shell (the message can reach a toast). */
function requireNative(): TexpileNative {
	const n = nativeBridge();
	if (!n) throw new Error('File access requires the Texpile desktop app.');
	return n;
}

/** whether we're running inside the Electron shell. */
export function isDesktop(): boolean {
	return !!nativeBridge()?.openFolder;
}

/** opens the native folder picker; null when cancelled or outside the desktop shell. */
export async function pickFolder(): Promise<string | null> {
	const n = nativeBridge();
	return n ? n.openFolder() : null;
}

/** registers this window as the folder's owner, or with kind 'file' as a lone file's (its folder stays free).
 *  { ok:false } means another window already has it open (that window was focused); the caller should abort its own open. */
export async function claimWorkspace(root: string, kind: 'file' | 'folder' = 'folder'): Promise<{ ok: boolean; reason?: string }> {
	const n = nativeBridge();
	if (!n?.claimWorkspace) return { ok: true }; // browser dev: single window, nothing to claim
	try {
		return await n.claimWorkspace(root, kind);
	} catch {
		return { ok: true };
	}
}

/** marks this window as back on the start screen (frees the folder for other windows). */
export function releaseWorkspace(): void {
	void nativeBridge()
		?.releaseWorkspace?.()
		.catch(() => {});
}

/** opens an empty new window. */
export function openNewWindow(): void {
	void nativeBridge()?.newWindow?.();
}

/** folder picker + new window in one step; dedupes against windows that already have it. */
export function openFolderInNewWindow(): void {
	void nativeBridge()?.openFolderNewWindow?.();
}

// an IPC rejection reads "Error invoking remote method 'fs:x': Error: <msg>"; surface
// just <msg>, these strings end up verbatim in user-facing toasts
async function ipc<T>(call: Promise<T>): Promise<T> {
	try {
		return await call;
	} catch (e) {
		const raw = e instanceof Error ? e.message : String(e);
		throw new Error(raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, ''), { cause: e });
	}
}

export async function scanTexFiles(root: string): Promise<{ root: string; files: TexFile[] }> {
	return ipc(requireNative().fsScan(root));
}

export async function scanFiles(root: string, exts: string[]): Promise<{ root: string; files: TexFile[] }> {
	return ipc(requireNative().fsScan(root, exts.join(',')));
}

export async function scanTree(root: string): Promise<{ root: string; children: TreeEntry[] }> {
	return ipc(requireNative().fsTree(root));
}

/** tree + flat .tex list from ONE native traversal (the refresh path used to walk twice). */
export async function scanTreeAndFiles(root: string, exts?: string[]): Promise<{ root: string; children: TreeEntry[]; files: TexFile[] }> {
	return ipc(requireNative().fsTreeScan(root, exts?.join(',')));
}

async function op(payload: Record<string, unknown>): Promise<{ ok: boolean; trashed?: string }> {
	return ipc(requireNative().fsOp(payload));
}
/** the common case: run the op and discard the reply, which only 'trash' has anything in. */
async function opVoid(payload: Record<string, unknown>): Promise<void> {
	await op(payload);
}

export function createEntry(path: string, type: 'file' | 'dir', content = '') {
	return opVoid({ action: 'create', path, type, content });
}
export function deleteEntry(path: string) {
	return opVoid({ action: 'delete', path });
}
export function renameEntry(from: string, to: string) {
	return opVoid({ action: 'rename', from, to });
}
/** recursive copy; fails instead of overwriting an existing destination. */
export function copyEntry(from: string, to: string) {
	return opVoid({ action: 'copy', from, to });
}

/**
 * The undoable delete: back the entry up outside the workspace, then send it to the OS recycle bin.
 *
 * `backup` is null when the entry was too large to copy - still deleted, just not undoable here.
 * `recycled` is false when the OS had nowhere to put it and it had to be unlinked instead - or, with
 * `keep`, was left where it is (`kept`) for the caller to ask about. Both
 * are reported rather than inferred, because the two failures compound: neither one leaves anything
 * to recover from, and that is the only case worth interrupting the user about.
 */
export async function trashEntry(
	path: string,
	root: string,
	keep = false
): Promise<{ backup: string | null; recycled: boolean; kept?: boolean }> {
	const r = await ipc(requireNative().fsTrash({ path, root, keep }));
	return { backup: r?.backup ?? null, recycled: r?.recycled !== false, ...(r?.kept ? { kept: true } : {}) };
}

/** copy a backed-up entry back into place; refuses rather than overwrite whatever stands at `to`. */
export function restoreEntry(from: string, to: string) {
	return opVoid({ action: 'restore', from, to });
}

/** discard this folder's undo backups; called when the workspace is opened. */
export async function purgeUndoBackups(root: string): Promise<void> {
	await ipc(requireNative().fsPurgeUndo(root));
}

/** select the file in the OS file manager. A no-op outside the desktop shell. */
export async function revealItem(path: string): Promise<void> {
	await nativeBridge()?.revealItem?.(path);
}

/**
 * Offer PDF bytes the renderer is holding through a native save dialog. Bytes rather than a path:
 * a collaboration guest only ever has the document in memory. `{saved: false}` covers both a
 * cancelled dialog and a non-desktop shell, so callers treat them the same: say nothing.
 */
export async function savePdfBytes(bytes: Uint8Array, defaultName: string): Promise<{ saved: boolean; path?: string }> {
	if (__WEB__) {
		const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
		Object.assign(document.createElement('a'), { href: url, download: defaultName }).click();
		// Safari reads the file after the click returns
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
		return { saved: true };
	}
	return (await nativeBridge()?.savePdfBytes?.({ bytes, defaultName })) ?? { saved: false };
}

export async function readTextFile(path: string): Promise<string> {
	return (await ipc(requireNative().fsRead(path))).content;
}

/** the text plus the encoding its bytes were found in, decided in the main process */
export async function readSourceFile(path: string): Promise<SourceRead> {
	const r = await ipc(requireNative().fsRead(path));
	return { text: r.content, encoding: r.encoding };
}

export async function resolveRealRelative(root: string, rel: string): Promise<string | null> {
	const real = await nativeBridge()
		?.fsRealRelative(root, rel)
		.catch(() => null);
	return real ?? null;
}

/** the first bytes only: whether the file looks binary, and its size. null when the bridge predates it. */
export async function probeFile(path: string): Promise<{ size: number; binary: boolean } | null> {
	const probe = requireNative().fsProbe;
	return probe ? ipc(probe(path)) : null;
}

export async function writeTextFile(path: string, content: string): Promise<void> {
	await ipc(requireNative().fsWrite(path, content));
}

export async function writeBinaryFile(path: string, file: Blob): Promise<void> {
	await ipc(requireNative().fsWriteBinary(path, await file.arrayBuffer()));
}

/** reindents LaTeX source via latexindent; throws if it isn't installed. */
export async function formatLatexDocument(path: string, text: string): Promise<string> {
	return (await ipc(requireNative().fsFormatLatex(path, text))).formatted;
}

// URL serving a local file's raw bytes (editor images, the compiled PDF). texfile:// answers
// with CORS headers so it works from both the packaged app:// origin and the vite dev origin.
export function fileUrl(path: string): string {
	return `texfile://local/?path=${encodeURIComponent(path)}`;
}

/** never throws; used to poll for a freshly written compile output. */
export async function statFile(path: string): Promise<{ exists: boolean; mtimeMs: number; size: number; isDirectory: boolean }> {
	try {
		return await requireNative().fsStat(path);
	} catch {
		return { exists: false, mtimeMs: 0, size: 0, isDirectory: false };
	}
}

/** project-wide "Find in Files": matching lines across the folder, grouped by file. */
export async function searchInFolder(
	root: string,
	query: string,
	opts?: { regex?: boolean; caseSensitive?: boolean }
): Promise<{ results: SearchFileResult[]; truncated: boolean; total?: number; error?: string }> {
	try {
		return await requireNative().fsSearch(root, query, !!opts?.regex, !!opts?.caseSensitive);
	} catch (e) {
		return { results: [], truncated: false, error: e instanceof Error ? e.message : String(e) };
	}
}

export { detectEol, toLf, fromLf, type Eol } from './edits/lineEndings';

/** basename helper that works for both / and \ separators. */
export function basename(path: string): string {
	return path.split(/[\\/]/).pop() || path;
}

export function dirname(path: string): string {
	const parts = path.split(/[\\/]/);
	parts.pop();
	return parts.join('/');
}

export function pathKey(path: string): string {
	return fileIdentityKey(path);
}

export function samePath(a: string, b: string) {
	return isSameFile(a, b);
}

/** `abs` written relative to `root` with forward slashes, or null when it is not under it */
export function relativeInside(root: string, abs: string): string | null {
	if (!root || !abs) return null;
	return pathBelow(root, abs);
}

/** where a File the user picked lives on disk; '' outside the desktop bridge */
export function pathOfPickedFile(file: File): string {
	return nativeBridge()?.filePathOf?.(file) ?? '';
}

// joins dir + rel using the dir's own separator so results match the native paths the scan/tree
// return; a mixed "C:\ws/sub" path would miss the exact-match file-tree highlight
export function joinPath(dir: string, rel: string): string {
	if (!dir) return rel;
	const sep = dir.includes('\\') ? '\\' : '/';
	const cleanRel = rel.replace(/^[\\/]+/, '').replace(/[\\/]/g, sep);
	return `${dir.replace(/[\\/]+$/, '')}${sep}${cleanRel}`;
}

/**
 * Collapse '.' and '..' segments without touching the filesystem. Native calls resolve these
 * themselves, but string-matched paths (a guest's manifest lookups, tree highlights) need the
 * canonical form. A '..' that would climb past the first segment is KEPT, so a caller can still
 * see the path escaping its base instead of getting a silently reanchored one.
 */
export function normalizePath(p: string): string {
	const sep = p.includes('\\') ? '\\' : '/';
	function isRootSeg(s: string) {
		return s === '' || /^[A-Za-z]:$/.test(s);
	}
	const out: string[] = [];
	for (const part of p.split(/[\\/]/)) {
		if (part === '.' || (part === '' && out.length > 0)) continue;
		if (part === '..' && out.length && out[out.length - 1] !== '..' && !isRootSeg(out[out.length - 1])) out.pop();
		else out.push(part);
	}
	return out.join(sep);
}

/** is `p` the workspace root or inside it */
export function underRoot(root: string, p: string): boolean {
	return isFileInside(root.replace(/[\\/]+$/, ''), p);
}

/** untitled.tex -> untitled1.tex when taken, so a pre-filled "New" name can't collide. */
export function freeName(name: string, taken: Iterable<string>): string {
	const used = new Set([...taken].map((n) => n.toLowerCase()));
	if (!used.has(name.toLowerCase())) return name;
	const dot = name.lastIndexOf('.');
	const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
	let i = 1;
	while (used.has(`${stem}${i}${ext}`.toLowerCase())) i++;
	return `${stem}${i}${ext}`;
}

/** recovers the absolute path encoded in a fileUrl(), or null if not one. */
export function pathFromFileUrl(url: string): string | null {
	const m = url.match(/^texfile:\/\/local\/?\?path=([^&]+)/);
	return m ? decodeURIComponent(m[1]) : null;
}

/** true for srcs that should NOT be treated as on-disk relative paths. */
export function isRemoteSrc(src: string): boolean {
	return /^(https?:|data:|blob:|file:|texfile:|\/)/i.test(src);
}

/** makes an absolute path relative to a directory (best-effort, forward slashes). */
export function relativeTo(dir: string, abs: string): string {
	const d = dir.replace(/[\\/]+$/, '') + '/';
	const a = abs.replace(/\\/g, '/');
	const dd = d.replace(/\\/g, '/');
	return a.startsWith(dd) ? a.slice(dd.length) : abs;
}
