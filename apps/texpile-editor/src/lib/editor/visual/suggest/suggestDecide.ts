// an Accept or a Reject in the visual editor, made in the document like an edit: the rest of it stays as drawn
import type { Transaction, EditorState } from 'prosemirror-state';
import { cutsOf, stripCuts } from './suggestStrip';

/** `id` accepted (its old words go, its new ones stay unmarked) or rejected (the other way round); null when the
 *  document does not hold it */
export function decideInDoc(state: EditorState, id: string, accept: boolean): Transaction | null {
	const version = accept ? 'new' : 'old';
	const found = cutsOf(state.doc, version, id);
	if (!found.cuts.length && !found.flagged.length && !holdsMark(state, id)) return null;
	const done = stripCuts(state.doc, version, found, id);
	const tr = state.tr;
	for (const step of done.steps) tr.step(step);
	return tr;
}

function holdsMark(state: EditorState, id: string): boolean {
	let found = false;
	state.doc.descendants((node) => {
		if (found) return false;
		found = node.marks.some((m) => m.attrs.id === id && m.type.name.startsWith('suggest_'));
		return !found;
	});
	return found;
}
