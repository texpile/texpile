// a parse of the file has no suggestions drawn in it: laid over the open document, their blocks stay as they are drawn
import type { Node as PMNode } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { computeBlockPatches } from '../blockPatch';
import { docHoldsSuggestions, positionsBack, stripSuggestions } from './suggestStrip';

/** `parsed` with the suggestions of `live` in every block that writes the same file with or without them */
export function withDrawnSuggestions(live: PMNode, parsed: PMNode): PMNode {
	if (!docHoldsSuggestions(live)) return parsed;
	const stripped = stripSuggestions(live);
	const back = positionsBack(stripped);
	if (!back) return parsed;
	const tr = new Transform(live);
	for (const p of computeBlockPatches(stripped.doc, parsed).reverse()) {
		const from = back.map(p.from, 1);
		tr.replaceWith(from, Math.max(from, back.map(p.to, -1)), p.nodes);
	}
	stampAs(tr, parsed);
	return parsed.type.create(parsed.attrs, tr.doc.content, parsed.marks);
}

function stampAs(tr: Transform, parsed: PMNode): void {
	const stripped = stripSuggestions(tr.doc);
	const back = positionsBack(stripped);
	if (stripped.doc.childCount !== parsed.childCount) return;
	parsed.forEach((want, offset) => {
		const at = back ? back.map(offset, 1) : offset;
		const drawn = tr.doc.nodeAt(at)!;
		if (drawn.type === want.type) tr.setNodeMarkup(at, null, { ...want.attrs, suggest: drawn.attrs.suggest }, drawn.marks);
	});
}
