import { resolveMergeOnto } from '$lib/diff/comparison/mergeResolve';
import type { OtOp } from './otOp';
import { applyEdits, editsBetween, type MergeEdit } from '$lib/mirror/textEdits';
import { editsToOtOp } from './yTextOps';

/** how to bring the local text and the server's together after the link lost track of the server */
export type Reconciliation = {
	/** edits on the local text */
	localEdits: MergeEdit[];
	/** the op that brings the server text to the same result */
	serverOp: OtOp;
	/** the words changed on both sides; the local text gives way to the server's */
	conflict: boolean;
};

/** `base` is the last text the server was known to hold */
export function reconcileTexts(base: string, local: string, server: string): Reconciliation {
	if (local === server) return { localEdits: [], serverOp: [], conflict: false };
	if (base === server) return { localEdits: [], serverOp: editsToOtOp(server, editsBetween(server, local)), conflict: false };
	if (base === local) return { localEdits: editsBetween(local, server), serverOp: [], conflict: false };
	const merge = resolveMergeOnto(server, base, local);
	if (!merge) return { localEdits: editsBetween(local, server), serverOp: [], conflict: true };
	const merged = applyEdits(local, merge);
	return { localEdits: merge, serverOp: editsToOtOp(server, editsBetween(server, merged)), conflict: false };
}
