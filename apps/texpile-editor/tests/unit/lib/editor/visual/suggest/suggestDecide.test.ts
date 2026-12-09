import { expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { recordTransaction } from '$lib/editor/visual/suggest/record/suggestRecord';
import { writeVisualFile } from '$lib/workspace/suggestions/visualWrite';
import { decideInDoc } from '$lib/editor/visual/suggest/suggestDecide';
import { stripSuggestions } from '$lib/editor/visual/suggest/suggestStrip';

const FILE =
	'\\documentclass{article}\n\\begin{document}\nWe observe that past activations recover a fraction of the error.\n\\end{document}\n';

function suggested(): { state: EditorState; lp: ReturnType<typeof parseLatexFile> } {
	const lp = parseLatexFile(FILE);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	const at = (s: string) => {
		let found = -1;
		state.doc.descendants((n, pos) => {
			if (found < 0 && n.isText && n.text!.includes(s)) found = pos + n.text!.indexOf(s);
		});
		return found;
	};
	let n = 0;
	const setup = { mode: () => 'suggesting' as const, mine: () => true, newId: () => `s${++n}` };
	const from = at('past ');
	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, from + 'past '.length)));
	state = state.apply(recordTransaction(state, state.tr.deleteSelection(), setup));
	const end = at('error') + 'error'.length;
	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, end)));
	state = state.apply(recordTransaction(state, state.tr.insertText(' here'), setup));
	return { state, lp };
}

it('rejects one suggestion in the document and leaves the other drawn', () => {
	const { state, lp } = suggested();
	const next = state.apply(decideInDoc(state, 's1', false)!);
	expect(writeVisualFile('tex', lp as never, next.doc).text).toContain(
		'We observe that past activations recover a fraction of the error here.'
	);
	expect(stripSuggestions(next.doc, 'old').doc.textContent).toContain('the error.');
	expect(decideInDoc(next, 's1', false)).toBeNull();
});

it('accepts one suggestion in the document and leaves the other drawn', () => {
	const { state, lp } = suggested();
	const next = state.apply(decideInDoc(state, 's2', true)!);
	expect(writeVisualFile('tex', lp as never, next.doc).text).toContain('We observe that activations recover a fraction of the error here.');
	expect(stripSuggestions(next.doc, 'old').doc.textContent).toContain('past activations recover a fraction of the error here.');
});
