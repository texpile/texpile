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
	const ids = idsToAdopt([{ id: 'mine', from: 60, to: 60, restore: 'past ' }], [{ id: 'host', from: 60, to: 60, restore: 'past ' }], FILE)!;
	expect([...ids]).toEqual([['mine', 'host']]);
	expect([...liveSuggestionWords(state.apply(renameSuggestions(state, ids)).doc).keys()]).toEqual(['host']);
	expect(
		idsToAdopt([{ id: 'mine', from: 60, to: 60, restore: 'past ' }], [{ id: 'host', from: 61, to: 61, restore: 'past ' }], FILE)
	).toBeNull();
});

it('takes the ids of the same suggestions in the shape Overleaf keeps them', () => {
	const text = FILE.replace('past activations', 'prior activations');
	const at = text.indexOf('prior');
	// a word typed over: the editor holds "past" to "prior", Overleaf the letters that changed
	expect([
		...idsToAdopt([{ id: 'mine', from: at, to: at + 5, restore: 'past' }], [{ id: 'ol', from: at + 1, to: at + 5, restore: 'ast' }], text)!
	]).toEqual([['mine', 'ol']]);
	// words taken out and new ones typed in their place: two in the editor, one replace on Overleaf
	const held = [
		{ id: 'gone', from: at, to: at, restore: 'past ' },
		{ id: 'typed', from: at, to: at + 6, restore: '' }
	];
	expect([...idsToAdopt(held, [{ id: 'ol', from: at, to: at + 6, restore: 'past ' }], text)!]).toEqual([
		['gone', 'ol'],
		['typed', 'ol']
	]);
});

it('takes the id of a new word Overleaf placed on the other side of a space', () => {
	// " very" typed after "past" in the editor, which the text diff wrote as "very " after the space
	const text = FILE.replace('past activations', 'past very activations');
	const at = text.indexOf(' very');
	expect([
		...idsToAdopt([{ id: 'mine', from: at, to: at + 5, restore: '' }], [{ id: 'ol', from: at + 1, to: at + 6, restore: '' }], text)!
	]).toEqual([['mine', 'ol']]);
});
