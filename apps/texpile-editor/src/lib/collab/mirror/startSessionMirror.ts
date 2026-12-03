import { collabGuest } from '../guestStore.svelte';
import { BidirectionalFsMirror, type MirrorWorkspace } from '$lib/mirror/bidirectionalFsMirror';
import { SessionRemote } from './sessionRemote';

/** the mirror of the session this window joined, for the folder that holds it */
export function sessionMirror(workspace: MirrorWorkspace): BidirectionalFsMirror {
	return new BidirectionalFsMirror(workspace, new SessionRemote(collabGuest));
}
