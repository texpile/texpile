import type { OverleafJoinedProject, OverleafPermission } from '../native/overleafTypes';

/** whether the project tracks this user's edits; a reviewer's are always tracked */
export function isTracking(state: OverleafJoinedProject['trackChangesState'], userId: string, permission: OverleafPermission): boolean {
	if (permission === 'review' || state === true) return true;
	return typeof state === 'object' && state !== null && state[userId] === true;
}
