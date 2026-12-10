// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { editMode } from '$lib/comments/activeSuggestions.svelte';
import { cmSuggestions, setSuggestionRanges, type SuggestionRange } from '$lib/editor/source/cmSuggestions';

const TEXT = `One paragraph of prose.\n\nA second one follows it.\n`;

function drawn(text: string, ranges: SuggestionRange[]) {
	editMode.current = 'suggesting';
	const place = document.createElement('div');
	document.body.appendChild(place);
	const view = new EditorView({ state: EditorState.create({ doc: text, extensions: [cmSuggestions()] }), parent: place });
	view.dispatch({ effects: setSuggestionRanges.of(ranges) });
	const seen = {
		old: [...view.dom.querySelectorAll('.cm-suggest-old-line')].map((e) => e.textContent),
		added: [...view.dom.querySelectorAll('.cm-suggest-added-line')].map((e) => e.textContent)
	};
	view.destroy();
	return seen;
}

describe('a suggestion across a line break, drawn as a diff hunk', () => {
	it('shows the line a split took apart above the lines it made', () => {
		const at = TEXT.indexOf('\n\n');
		const seen = drawn(TEXT, [{ id: 'split', from: at, to: at + 2, restore: '', mine: true }]);
		expect(seen.old).toEqual(['One paragraph of prose.A second one follows it.']);
		expect(seen.added).toEqual(['One paragraph of prose.', '', 'A second one follows it.']);
	});

	it('shows the lines a join took out above the line it made', () => {
		const at = TEXT.indexOf('prose.') + 'prose.'.length;
		const seen = drawn(`One paragraph of prose.A second one follows it.\n`, [
			{ id: 'join', from: at, to: at, restore: '\n\n', mine: true }
		]);
		expect(seen.old).toEqual(['One paragraph of prose.', '​', 'A second one follows it.']);
		expect(seen.added).toEqual(['One paragraph of prose.A second one follows it.']);
	});
});
