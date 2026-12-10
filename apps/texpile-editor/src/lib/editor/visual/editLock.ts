// where the document takes no edit: Viewing everywhere, and whatever a suggestion took out
import type { Node as PMNode } from 'prosemirror-model';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { insideTakenOut } from './suggest/record/suggestCaret';

/** the node at `pos` opens read-only */
export function takesNoEdits(doc: PMNode, pos: number): boolean {
	if (collabHost.readOnly) return true;
	const node = doc.nodeAt(pos);
	return insideTakenOut(doc, pos, pos + (node?.nodeSize ?? 0));
}
