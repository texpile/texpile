import type * as Y from 'yjs';
import type { EditSession } from './editSession';
import { EDIT_ORIGIN } from './sharedFiles';
import { collabGuest } from './guestStore.svelte';
import { createFileUndo } from '$lib/buffers/fileUndo';
import { guestRelPath } from './sessionProvider';
import { viewing } from '$lib/comments/activeSuggestions.svelte';

// a file's history on this side, for every editor on it; it goes with the session's doc
const histories = new WeakMap<Y.Text, Y.UndoManager>();
function historyOf(ytext: Y.Text, path: string): Y.UndoManager {
	let um = histories.get(ytext);
	if (!um) {
		um = createFileUndo(ytext, path);
		histories.set(ytext, um);
	}
	return um;
}

function takesNoEdits(rel: string): boolean {
	return viewing.current || collabGuest.isLocked(rel);
}

// adapts the guest controller to the EditSession shape WorkspaceView drives; host-only methods
// are no-ops (a guest owns no disk, never materializes, never compiles)
export const guestSession: EditSession = {
	get active() {
		return collabGuest.status === 'online' || collabGuest.status === 'reconnecting';
	},
	isGuest: true,
	get manifestRev() {
		return collabGuest.rev;
	},
	get guestPdf() {
		return collabGuest.pdf;
	},
	onCompileRequest: null,
	onSyncRequest: null,
	onFileOp: null,
	shareCompileIntel() {},
	get compileIntel() {
		return collabGuest.compileIntel;
	},
	shareParseContext() {},
	shareFolderSnippets() {},
	get folderSnippets() {
		return collabGuest.folderSnippets;
	},
	get parseContext() {
		return collabGuest.parseContext;
	},
	sharedKindOf(path) {
		if (!path) return null;
		const rel = guestRelPath(path);
		return collabGuest.files.find((f) => f.rel === rel)?.kind ?? null;
	},
	collabFor(path) {
		if (!path) return null;
		const rel = guestRelPath(path);
		const ytext = collabGuest.ytextFor(rel);
		const awareness = collabGuest.awareness;
		return ytext && awareness ? { ytext, awareness, readOnly: takesNoEdits(rel), undo: historyOf(ytext, rel) } : null;
	},
	// the guest visual editor's write path; the change syncs to the host, whose materializer lands
	// it on disk. The source editor is Y-bound, so its calls arrive content-equal and change nothing.
	edit(path, content, before) {
		if (!path) return;
		const rel = guestRelPath(path);
		if (takesNoEdits(rel)) return;
		const t = collabGuest.ytextFor(rel);
		if (!t) return;
		function lf(s: string) {
			return s.replace(/\r\n?/g, '\n');
		}
		collabGuest.fork?.fold(t, lf(content), before === undefined ? undefined : lf(before), EDIT_ORIGIN);
	},
	async beforeOpen() {},
	setVisualLock() {},
	async syncTree() {},
	async pushPdf() {},
	async end() {
		collabGuest.leave();
	},
	guestCount() {
		return collabGuest.peers.length;
	}
};
