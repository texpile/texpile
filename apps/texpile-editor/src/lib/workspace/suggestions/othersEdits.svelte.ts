// other people's changes to the open file, in a session's page and in a folder that follows a session
import type * as Y from 'yjs';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { BRIDGE_ORIGIN } from '$lib/collab/mirror/textBridge';
import { changedSpans } from '$lib/collab/sharedFiles';
import { relativeTo } from '$lib/comments/store.svelte';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { workspaceRoot } from '../workspaceStore';
import type { CommentsController } from '../commentsController.svelte';

const REST_MS = 1500;
// whether this window made the open file's last change, and so knows exactly where it left the comments
let typedHere = false;

type OthersEditsDeps = {
	ctl: CommentsController;
	path: () => string | null;
	guest: () => boolean;
	/** each window of a shared project records its own suggestions */
	eachRecords: () => boolean;
};

function openText(path: string, guest: boolean): Y.Text | null {
	if (guest) return collabGuest.ytextFor(path);
	const rel = collabHost.keyOf(path);
	return rel ? (collabHost.files?.text(rel) ?? null) : null;
}

/** who made a change, in which mode; null for this window's own */
function authorOf(origin: unknown, guest: boolean): { by: string; mode: 'editing' | 'suggesting' } | null {
	if (guest) return collabGuest.remoteAuthorOf(origin);
	// the two copies of a file made equal on joining: nobody says whose words those are
	return origin === BRIDGE_ORIGIN ? (collabGuest.remoteAuthorOf() ?? { by: '', mode: 'editing' }) : null;
}

/** keeps the others' changes to the open file theirs: named, in their mode, and not compared as this reader's own typing */
export function attachOthersEdits(d: OthersEditsDeps): void {
	$effect(() => {
		const guest = d.guest();
		if (!guest && mirrorStatus.kind !== 'session') return;
		void collabGuest.rev;
		void collabHost.buffersRev;
		const path = d.path();
		const text = path ? openText(path, guest) : null;
		if (!path || !text) return;
		let running = text.toString();
		function onChange(ev: Y.YTextEvent): void {
			const before = running;
			running = text!.toString();
			const who = authorOf(ev.transaction.origin, guest);
			const file = d.ctl.activeFile;
			const root = workspaceRoot.current;
			typedHere = !who;
			if (!who || !file || !root || before === running || relativeTo(root, path!) !== file) return;
			d.ctl.remoteEdit(file, before, running, {
				...who,
				gestures: changedSpans(ev.delta, before, running),
				recordedThere: d.eachRecords()
			});
		}
		text.observe(onChange);
		return () => text.unobserve(onChange);
	});
}

/** once a shared project's file has stood still, one of its windows records where the suggestions and comments ended up.
 *  `moved`: for the first time since the text changed. A log that changed on its own asks for no second record of the
 *  comments, or two windows that place one differently would answer each other for ever */
export function recordAnchorsAtRest(d: { on: () => boolean; text: () => string; record: (text: string, moved: boolean) => void }): void {
	let seen = '';
	let moved = false;
	$effect(() => {
		if (!d.on()) return;
		const text = d.text();
		if (text !== seen) moved = true;
		seen = text;
		function record(): void {
			d.record(text, moved);
			moved = false;
		}
		// the one who typed last first, the rest apart from each other: one record spares the others theirs
		const timer = setTimeout(record, REST_MS * (typedHere ? 1 : 1.5 + Math.random()));
		return () => clearTimeout(timer);
	});
}
