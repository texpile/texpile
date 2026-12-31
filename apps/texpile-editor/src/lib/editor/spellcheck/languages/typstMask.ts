// the prose of Typst source, wherever it stands: every [content] of a code block or a call is read, its code is blank
import type { Tree } from '@lezer/common';

// the apostrophe of l'acqua is a SmartQuote
const PROSE = new Set(['Text', 'SmartQuote']);

export function maskTypst(src: string, tree: Tree): string {
	const blank = src.replace(/[^\n]/g, ' ');
	let out = '';
	let at = 0;
	tree.iterate({
		enter(node) {
			if (node.name === 'Raw') return false;
			if (!PROSE.has(node.name)) return;
			out += blank.slice(at, node.from) + src.slice(node.from, node.to);
			at = node.to;
		}
	});
	return out + blank.slice(at);
}
