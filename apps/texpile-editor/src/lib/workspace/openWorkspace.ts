// the one folder-open sequence: launch bootstrap, main's later pushes, and the start screen
import { fileService } from '$lib/files/service/fileService';
import { mark } from '$lib/debug/startupDoctor';
import { fileMode } from './fileMode.svelte';
import { navigate } from '$lib/router.svelte';
import { claimWorkspace, dirname, joinPath, nativeBridge, releaseWorkspace, samePath } from './fileSystem';
import { latexParserWorker } from './latexParserWorker';
import { landingFile } from './landingFile';
import {
	activeFilePath,
	openFile,
	activeCompare,
	addRecentFolder,
	savedLastFile,
	savedLastCompare,
	scanningRoot,
	texFiles,
	workspaceRoot
} from './workspaceStore';
import type { CompareRef } from './tabs.svelte';

export type BootOpen = { kind: 'file' | 'folder'; path: string };

/** 'elsewhere': another window already owns the folder and main focused it, so this one stays put. */
export type OpenOutcome = 'opened' | 'elsewhere' | 'missing';

/** what the main process handed this window at creation, or null for a plain start screen. */
export function bootOpen(): BootOpen | null {
	return nativeBridge()?.bootstrap?.open ?? null;
}

function show(root: string): void {
	workspaceRoot.current = root;
	texFiles.current = [];
	scanningRoot.current = root;
	openFile(null);
	if (!fileMode.current) addRecentFolder(root);
	navigate('/workspace');
}

function scanned(root: string): void {
	if (scanningRoot.current === root) scanningRoot.current = null;
}

// together, not serially: which file to reopen comes from storage, so only its stat has to wait.
// `compare` is the version that file was left compared against, when reopening a folder as it was
async function fill(root: string, want: string | null, compare: CompareRef | null = null, ready?: Promise<void>): Promise<void> {
	await ready;
	if (workspaceRoot.current !== root) return;
	const [files, wantExists] = await Promise.all([fileService.scanTexFiles(root), want ? fileService.exists(want) : Promise.resolve(false)]);
	if (workspaceRoot.current !== root) return; // moved on while we scanned
	// the scan's casing wins where it has the file: the tree matches paths as strings
	const landing = want && wantExists ? (files.find((f) => samePath(f.path, want))?.path ?? want) : null;
	texFiles.current = files;
	// opened by hand while the folder was still filling
	if (ready && activeFilePath.current) return;
	if (landing) {
		openFile(landing);
		if (compare) activeCompare.current = compare;
		return;
	}
	const detected = await landingFile(root, files);
	if (workspaceRoot.current !== root) return;
	openFile(detected);
}

/** the launch path: main created this window for this folder, so it is shown without asking */
export function adoptBootOpen(open: BootOpen): void {
	const root = open.kind === 'file' ? dirname(open.path) : open.path;
	fileMode.current = open.kind === 'file';
	// a lone file claims itself, so main routes nothing else into this window and does not remember the folder
	if (open.kind === 'file') void claimWorkspace(open.path, 'file');
	mark('folder-open');
	// a document is certain here, so warm the parser alongside the editor chunk
	latexParserWorker();
	show(root);
	const restoring = open.kind === 'folder';
	void fill(root, restoring ? savedLastFile(root) : open.path, restoring ? savedLastCompare(root) : null)
		.catch(() => {})
		.finally(() => scanned(root));
}

// Resolves once the workspace is on screen; the scan lands after it, as at launch. Waiting for the
// scan first put three round trips between the click and anything happening.
// `lone`: a single file, which claims itself rather than the folder
async function open(
	root: string,
	want: string | null,
	compare: CompareRef | null = null,
	lone: string | null = null,
	ready?: Promise<void>
): Promise<OpenOutcome> {
	mark('folder-open');
	// together, and both before navigating: claiming does not check the folder is still there, so a
	// recent-folders entry for a deleted one has to fail here rather than in an empty workspace
	const [claim, found] = await Promise.all([lone ? claimWorkspace(lone, 'file') : claimWorkspace(root), fileService.stat(root)]);
	if (!claim.ok) return 'elsewhere';
	if (!found.exists) {
		// the claim registered the dead path as this window's folder: hand it back
		if (workspaceRoot.current) void claimWorkspace(workspaceRoot.current);
		else releaseWorkspace();
		return 'missing';
	}
	latexParserWorker();
	show(root);
	void fill(root, want, compare, ready)
		.catch(() => {})
		.finally(() => scanned(root));
	return 'opened';
}

/** a folder picked on the start screen, or pushed at a window that is already running. `want` is
 *  the file to land on; omit it for whichever tab was focused there last. `ready`: the folder's files
 *  are there once it resolves */
export async function openFolderInWindow(root: string, want?: string | null, ready?: Promise<void>): Promise<OpenOutcome> {
	if (switchFolder) {
		await switchFolder(root, want ?? undefined);
		return 'opened';
	}
	fileMode.current = false;
	return want === undefined ? open(root, savedLastFile(root), savedLastCompare(root), null, ready) : open(root, want);
}

const ROOT_SEARCH_DEPTH = 5;

/** nearest ancestor with a marker, else the file's own folder. Nearest wins, .texpile first. */
export async function projectRootFor(filePath: string): Promise<string> {
	const first = dirname(filePath);
	let dir = first;
	for (let level = 0; level < ROOT_SEARCH_DEPTH; level++) {
		for (const marker of ['.texpile', '.git']) {
			if (await fileService.exists(joinPath(dir, marker))) return dir;
		}
		const up = dirname(dir);
		if (!up || up === dir) break;
		dir = up;
	}
	return first;
}

/** the open workspace's own folder switch, which claims the folder and sets its project up, as a lone file's window
 *  never did; the returned function lets go */
let switchFolder: ((root: string, want?: string) => Promise<void>) | null = null;
export function provideFolderSwitch(fn: (root: string, want?: string) => Promise<void>): () => void {
	switchFolder = fn;
	return () => {
		if (switchFolder === fn) switchFolder = null;
	};
}

/** re-root on the file's project, then show the chrome */
export async function openWorkspaceForFile(filePath: string): Promise<OpenOutcome> {
	const root = await projectRootFor(filePath);
	if (!switchFolder) return openFolderInWindow(root, filePath);
	await switchFolder(root, filePath);
	return 'opened';
}

/** OS "Open With": the file on its own, claimed by its path so its folder is not taken for a project */
export function openFileInWindow(filePath: string): Promise<OpenOutcome> {
	fileMode.current = true;
	return open(dirname(filePath), filePath, null, filePath);
}
