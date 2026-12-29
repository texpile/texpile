// the session whose texts the open folder's files are: the host's own buffers, or the joined session's
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import type { EditSession } from './editSession';
import { guestSession } from './guestSession';
import { collabHost } from './hostStore.svelte';
import { GUEST_ROOT } from './sessionProvider';

export function currentSession(): EditSession {
	return workspaceRoot.current === GUEST_ROOT ? guestSession : collabHost;
}

export function loadedText(path: string): string | null {
	return workspaceRoot.current === GUEST_ROOT ? (guestSession.collabFor(path)?.ytext.toString() ?? null) : collabHost.loadedText(path);
}
