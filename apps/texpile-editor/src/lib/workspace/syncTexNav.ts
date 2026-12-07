// SyncTeX navigation: source line <-> place in the PDF, in both directions, for host and guest.
// A guest has no .synctex data of its own (the host holds it), so both directions round-trip
// through the session and only the resulting scroll happens locally.
//
// SyncTeX needs the document compiled with -synctex=1; the default compile command does it.
import { synctexForward, synctexInverse } from '$lib/workspace/synctex';
import { remoteBuild } from '$lib/mirror/remoteBuild.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import type { ControlPayload } from '$lib/collab/protocol';
import { workspaceRoot, activeFilePath, activeFigure } from '$lib/workspace/workspaceStore';
import { samePath, relativeTo, joinPath } from '$lib/workspace/fileSystem';
import { compileConfig } from './projectConfigSync.svelte';
import { sourceCmView } from '$lib/stores/editorStore';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { programNotFound } from './toolMissing';
import { askForProgram } from '$lib/modals/window/missingProgram/missingProgram.svelte';

export type SyncTexDeps = {
	isGuest(): boolean;
	/** a session mirror folder showing the host's PDF, whose SyncTeX data only the host has */
	hostPdf(): boolean;
	getLoadedPath(): string | null;
	/** only .tex files carry SyncTeX positions */
	isTex(): boolean;
	/** root of the draft-mode preview, whose reconcile PDF has the layout the canvases show */
	getDraftRoot(): string;
	expectedPdfPath(): string | null;
	setPdfPaneOpen(open: boolean): void;
	/** scroll the mounted PDF pane, retrying while it is still mounting */
	scrollPdfTo(page: number, x: number, y: number, w: number, h: number): void;
	/** draft mode highlights inside DraftView instead of the standalone pane */
	syncDraftTo(page: number, x: number, y: number, w: number, h: number): void;
	openFileAtLine(file: string, line: number, selectText?: string): void;
};

/** normalize a path out of synctex to the workspace separator so it matches the open file */
export function normSyncPath(p: string): string {
	const root = workspaceRoot.current ?? '';
	const sep = root.includes('\\') ? '\\' : '/';
	return p.replace(/[\\/]+/g, sep);
}

export class SyncTexNav {
	constructor(private deps: SyncTexDeps) {}

	/** forward: a source line -> the matching place in the PDF (scroll + flash a highlight).
	 *  `ask` opens the setup window for a missing program; an agent's jump reports instead */
	async forwardToLine(line: number, column = 0, ask = true): Promise<void> {
		const d = this.deps;
		if (d.isGuest() || d.hostPdf()) {
			const root = workspaceRoot.current;
			const loaded = d.getLoadedPath();
			const path = loaded && d.hostPdf() && root ? relativeTo(root, loaded).replace(/\\/g, '/') : loaded;
			if (!path) return;
			const res = await collabGuest.syncForward(path, line);
			if (!res) return;
			d.setPdfPaneOpen(true);
			d.scrollPdfTo(res.page, res.x, res.y, res.w ?? 0, res.h ?? 0);
			return;
		}
		const remote = remoteBuild.current;
		if (remote) {
			const root = workspaceRoot.current;
			const path = d.getLoadedPath();
			if (!root || !path || !d.isTex()) return;
			const box = await remote.syncForward(relativeTo(root, path).replace(/\\/g, '/'), line);
			if (!box) {
				toaster.error({ title: 'SyncTeX', description: m.wsview_toast_synctex_no_match() });
				return;
			}
			d.setPdfPaneOpen(true);
			d.scrollPdfTo(box.page, box.x, box.y, box.w, box.h);
			return;
		}
		const live = compileConfig.current.latex.liveMode;
		const pdf = live ? d.getDraftRoot() + '/_draft/draft.pdf' : d.expectedPdfPath();
		const path = d.getLoadedPath();
		if (!path || !d.isTex() || !pdf) return;
		const res = await synctexForward(pdf, path, line, column);
		console.debug('[synctex] forward', { tex: path, line, column, pdf, res });
		if (!res.ok) {
			const missing = programNotFound(res.error);
			if (missing && ask && askForProgram(missing)) return;
			toaster.error({ title: 'SyncTeX', description: res.error ?? m.wsview_toast_synctex_no_match() });
			return;
		}
		d.setPdfPaneOpen(true);
		if (live) d.syncDraftTo(res.page, res.h, res.v, res.width, res.height);
		else d.scrollPdfTo(res.page, res.h, res.v, res.width, res.height);
	}

	/** forward from the current cursor (the header "Sync to PDF" button) */
	async forwardFromCursor(): Promise<void> {
		const cm = sourceCmView.current;
		if (!cm || !cm.dom.isConnected) return;
		const head = cm.state.selection.main.head;
		const line = cm.state.doc.lineAt(head);
		await this.forwardToLine(line.number, head - line.from);
	}

	/** inverse: a double-click in the PDF opens the source at the matching line. selectText lets
	 * the editor snap to the real text even if the line drifted since the compile. */
	async inverseFromClick(page: number, x: number, y: number, selectText?: string): Promise<void> {
		const d = this.deps;
		if (d.isGuest() || d.hostPdf()) {
			const res = await collabGuest.syncInverse(page, x, y);
			const root = workspaceRoot.current;
			if (res && res.line >= 1)
				d.openFileAtLine(d.hostPdf() && root ? joinPath(root, res.file) : res.file, res.line, res.selectText ?? selectText);
			return;
		}
		const remote = remoteBuild.current;
		if (remote) {
			const root = workspaceRoot.current;
			const source = await remote.syncInverse(page, x, y);
			if (root && source) d.openFileAtLine(joinPath(root, source.file), source.line, selectText);
			return;
		}
		const pdf = d.expectedPdfPath();
		if (!pdf) return;
		const res = await synctexInverse(pdf, page, x, y);
		console.debug('[synctex] inverse', { pdf, page, x, y, res, selectText });
		if (res.ok && res.input && res.line >= 1) d.openFileAtLine(normSyncPath(res.input), res.line, selectText);
	}
}

/** host side of a guest's SyncTeX request: only the host has the .synctex data, so it resolves
 * against its own PDF and replies with a workspace-relative file (guests key on relative paths). */
export async function resolveGuestSyncRequest(payload: ControlPayload, root: string, pdf: string): Promise<ControlPayload | null> {
	const remote = remoteBuild.current;
	if (remote && payload.kind === 'synctex-inverse') {
		const source = await remote.syncInverse(payload.page, payload.x, payload.y);
		return source && { kind: 'synctex-inverse-result', reqId: payload.reqId, file: source.file, line: source.line };
	}
	if (remote && payload.kind === 'synctex-forward') {
		const box = await remote.syncForward(payload.file, payload.line);
		return box && { kind: 'synctex-forward-result', reqId: payload.reqId, page: box.page, x: box.x, y: box.y, w: box.w, h: box.h };
	}
	if (payload.kind === 'synctex-inverse') {
		const res = await synctexInverse(pdf, payload.page, payload.x, payload.y);
		if (!res.ok || !res.input || res.line < 1) return null;
		return {
			kind: 'synctex-inverse-result',
			reqId: payload.reqId,
			file: relativeTo(root, normSyncPath(res.input)).replace(/\\/g, '/'),
			line: res.line
		};
	}
	if (payload.kind !== 'synctex-forward') return null; // not a sync request; nothing to reply
	const res = await synctexForward(pdf, joinPath(root, payload.file), payload.line);
	if (!res.ok) return null;
	return { kind: 'synctex-forward-result', reqId: payload.reqId, page: res.page, x: res.h, y: res.v, w: res.width, h: res.height };
}

/** a guest's file keys are manifest-relative, but resolved jump targets (the Problems panel
 * root-joins via resolveLogPath) arrive prefixed with the synthetic 'session' root. Strip it back
 * off, else activeFilePath -> the Y.Text binding keys on 'session/foo.tex' and opens an empty
 * buffer instead of the real shared file. No-op for host absolute paths. */
export function sessionRelativeTarget(file: string, isGuest: boolean): string {
	const root = workspaceRoot.current;
	return isGuest && root && file.startsWith(root + '/') ? file.slice(root.length + 1) : file;
}

export function needsActivate(target: string): boolean {
	return !samePath(activeFilePath.current ?? '', target) || activeFigure.current !== null;
}
