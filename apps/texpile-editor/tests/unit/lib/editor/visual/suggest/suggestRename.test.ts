import { expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { recordTransaction } from '$lib/editor/visual/suggest/record/suggestRecord';
import { idsToAdopt, renameSuggestions } from '$lib/editor/visual/suggest/suggestRename';
import { liveSuggestionWords } from '$lib/editor/visual/suggest/suggestLiveWords';

const FILE = '\\documentclass{article}\n\\begin{document}\nWe observe that past activations recover the error.\n\\end{document}\n';

it('takes the log ids for the suggestions the document holds at the same places', () => {
	const lp = parseLatexFile(FILE);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	let from = -1;
	state.doc.descendants((n, pos) => {
		if (from < 0 && n.isText && n.text!.includes('past ')) from = pos + n.text!.indexOf('past ');
	});
	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, from + 5)));
	state = state.apply(
		recordTransaction(state, state.tr.deleteSelection(), { mode: () => 'suggesting', mine: () => true, newId: () => 'mine' })
	);
	const ids = idsToAdopt([{ id: 'mine', from: 60, to: 60, restore: 'past ' }], [{ id: 'host', from: 60, to: 60, restore: 'past ' }])!;
	expect([...ids]).toEqual([['mine', 'host']]);
	expect([...liveSuggestionWords(state.apply(renameSuggestions(state, ids)).doc).keys()]).toEqual(['host']);
	expect(idsToAdopt([{ id: 'mine', from: 60, to: 60, restore: 'past ' }], [{ id: 'host', from: 61, to: 61, restore: 'past ' }])).toBeNull();
});
