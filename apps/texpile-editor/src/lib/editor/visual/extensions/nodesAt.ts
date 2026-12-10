import type { Node as PMNode } from 'prosemirror-model';

/** the nodes starting at `positions`, in one walk: nodeAt scans a long paper's blocks from the start for every one */
export function nodesAt(doc: PMNode, positions: Iterable<number>): Map<number, PMNode> {
	const wanted = [...positions].sort((a, b) => a - b);
	const out = new Map<number, PMNode>();
	if (wanted.length === 0) return out;
	let i = 0;
	doc.nodesBetween(wanted[0], wanted[wanted.length - 1] + 1, (node, pos) => {
		while (i < wanted.length && wanted[i] < pos) i++;
		if (i === wanted.length) return false;
		let next = i;
		if (wanted[i] === pos) {
			out.set(pos, node);
			next++;
		}
		return next < wanted.length && wanted[next] < pos + node.nodeSize;
	});
	return out;
}
