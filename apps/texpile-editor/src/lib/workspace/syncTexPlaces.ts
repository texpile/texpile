// What SyncTeX says about a place, wherever its data is: with the compiled PDF here, with the session's host, or with
// the remote project that compiled it. Files are root-relative, or absolute for one outside the folder (a package)
import { synctexForward, synctexInverse } from '$lib/workspace/synctex';
import { remoteBuild } from '$lib/mirror/remoteBuild.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { joinPath, relativeTo } from '$lib/workspace/fileSystem';

export type SyncTexSide = {
	/** the PDF on screen is the host's, and so is its SyncTeX data */
	fromHost(): boolean;
	expectedPdfPath(): string | null;
};

export type SourcePlace = { file: string; line: number; selectText?: string };
/** points from the page's top left; `page` from 1 */
export type PageBox = { page: number; left: number; top: number; width: number; height: number };

/** normalize a path out of synctex to the workspace separator so it matches the open file */
export function normSyncPath(p: string): string {
	const root = workspaceRoot.current ?? '';
	const sep = root.includes('\\') ? '\\' : '/';
	return p.replace(/[\\/]+/g, sep);
}

/** the path the workspace opens a place's file by; a guest's files are keyed by their relative paths */
export function openPathOf(file: string, guest: boolean): string {
	const root = workspaceRoot.current;
	return guest || !root || /^(?:[A-Za-z]:)?[\\/]/.test(file) ? normSyncPath(file) : joinPath(root, file);
}

function relative(path: string): string {
	return relativeTo(workspaceRoot.current ?? '', normSyncPath(path)).replace(/\\/g, '/');
}

/** the source line behind a point of a page, in points from its top left */
export async function sourcePlaceOf(d: SyncTexSide, page: number, x: number, y: number): Promise<SourcePlace | null> {
	if (d.fromHost()) {
		const res = await collabGuest.syncInverse(page, x, y);
		return res && res.line >= 1 ? { file: res.file, line: res.line, selectText: res.selectText } : null;
	}
	if (remoteBuild.current) return remoteBuild.current.syncInverse(page, x, y);
	const pdf = d.expectedPdfPath();
	if (!pdf) return null;
	const res = await synctexInverse(pdf, page, x, y);
	console.debug('[synctex] inverse', { pdf, page, x, y, res });
	return res.ok && res.input && res.line >= 1 ? { file: relative(res.input), line: res.line } : null;
}

/** where a source line prints */
export async function pageBoxOf(d: SyncTexSide, file: string, line: number): Promise<PageBox | null> {
	function box(page: number, x: number, bottom: number, w = 0, h = 0): PageBox {
		return { page, left: x, top: bottom - h, width: w, height: h };
	}
	if (d.fromHost()) {
		const res = await collabGuest.syncForward(file, line);
		return res && box(res.page, res.x, res.y, res.w, res.h);
	}
	if (remoteBuild.current) {
		const res = await remoteBuild.current.syncForward(file, line);
		return res && box(res.page, res.x, res.y, res.w, res.h);
	}
	const pdf = d.expectedPdfPath();
	const root = workspaceRoot.current;
	if (!pdf || !root) return null;
	const res = await synctexForward(pdf, joinPath(root, file), line);
	return res.ok ? box(res.page, res.h, res.v, res.width, res.height) : null;
}
