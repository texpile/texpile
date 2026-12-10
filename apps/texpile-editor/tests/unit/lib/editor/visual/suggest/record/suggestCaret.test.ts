import { expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { joinBackward } from 'prosemirror-commands';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { editsTakenOut } from '$lib/editor/visual/suggest/record/suggestCaret';

it('lets Backspace join two paragraphs that hold nothing taken out', () => {
	const doc = parseLatexFile('\\begin{document}\nFirst.\n\nSecond.\n\\end{document}\n').doc;
	const state = EditorState.create({ doc, selection: TextSelection.create(doc, doc.child(0).nodeSize + 1) });
	let joined = false;
	joinBackward(state, (tr) => {
		joined = true;
		expect(editsTakenOut(tr)).toBe(false);
	});
	expect(joined).toBe(true);
});
