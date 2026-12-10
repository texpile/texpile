import type { Node as PMNode } from 'prosemirror-model';
import { isAdded, isRemoved, suggestionOf } from './suggestSchema';

/** where an edit of the node at `pos` goes on: a suggested edit leaves its old copy there and the edited one right after */
export function editedCopyAt(doc: PMNode, pos: number): number {
	const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;
	if (!node || !(suggestionOf(node)?.removed || isRemoved(node.marks))) return pos;
	const next = doc.nodeAt(pos + node.nodeSize);
	return next && next.type === node.type && (suggestionOf(next)?.added || isAdded(next.marks)) ? pos + node.nodeSize : pos;
}
