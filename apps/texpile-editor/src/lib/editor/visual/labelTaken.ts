import type { Node as PMNode } from 'prosemirror-model';

/**
 * Something else in the document already answers to this name.
 *
 * Across ALL the things that carry a label, not just the kind being renamed: two different anchors
 * sharing a name means every reference to it resolves to whichever LaTeX saw last, and the editor
 * would draw both as valid. The float panels each checked only their own kind, which is why this
 * looks wider than what it replaces.
 */
export function labelTaken(doc: PMNode, name: string, ownPos: number): boolean {
	if (!name) return false;

	let taken = false;
	doc.descendants((node, pos) => {
		if (taken) return false;
		if (pos === ownPos) return;
		// the label chip keeps its name in `name`; every float keeps its own in `label`
		if ((node.type.name === 'label' ? node.attrs.name : node.attrs.label) === name) taken = true;
		// an align-family equation carries one label per line
		else if (Array.isArray(node.attrs.lineLabels) && node.attrs.lineLabels.includes(name)) taken = true;
	});
	return taken;
}

/** where the anchor answering to this name stands, the first one when several do */
export function labelPos(doc: PMNode, name: string): number | null {
	let found: number | null = null;
	doc.descendants((node, pos) => {
		if (found !== null) return false;
		const own = node.type.name === 'label' ? node.attrs.name : node.attrs.label;
		if (own === name || (Array.isArray(node.attrs.lineLabels) && node.attrs.lineLabels.includes(name))) found = pos;
		// a Typst label written after text stays a raw chip
		else if (node.type.name === 'inline_latex' && node.textContent === `<${name}>`) found = pos;
	});
	return found;
}

/** what a label names: a node carrying it, else the list item or top-level block its chip sits in */
export function labelledNodeAt(doc: PMNode, pos: number): number {
	if (!doc.nodeAt(pos)?.isInline) return pos;
	const $pos = doc.resolve(pos);
	// \section{...}\label{...} reads the label into the paragraph after the heading
	if ($pos.parentOffset === 0 && $pos.depth) {
		const $block = doc.resolve($pos.before());
		const before = $block.nodeBefore;
		if (before?.type.name === 'heading') return $block.pos - before.nodeSize;
	}
	for (let depth = $pos.depth; depth > 1; depth--) if ($pos.node(depth).type.name === 'list') return $pos.before(depth);
	return $pos.depth ? $pos.before(1) : pos;
}

/** every name an anchor in the document answers to */
export function labelsIn(doc: PMNode): Set<string> {
	const names = new Set<string>();
	doc.descendants((node) => {
		const own = node.type.name === 'label' ? node.attrs.name : node.attrs.label;
		if (typeof own === 'string' && own) names.add(own);
		if (Array.isArray(node.attrs.lineLabels)) for (const name of node.attrs.lineLabels) names.add(String(name));
		const written = node.type.name === 'inline_latex' ? /^<([^<>]+)>$/.exec(node.textContent) : null;
		if (written) names.add(written[1]);
	});
	return names;
}
