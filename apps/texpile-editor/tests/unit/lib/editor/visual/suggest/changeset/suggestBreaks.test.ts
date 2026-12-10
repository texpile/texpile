import { expect, it } from 'vitest';
import { EditorState } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { parseLatexFile, parseLatexRegion } from '$lib/workspace/latexRoundtrip';
import { marksOf, rebuildNow } from '$lib/editor/visual/suggest/suggestRebuild';

function built(text: string, entry: { from: number; to: number; restore: string }): PMNode {
	const lp = parseLatexFile(text);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	const view = {
		get state() {
			return state;
		},
		dispatch: (tr: never) => (state = state.apply(tr)),
		isDestroyed: false
	} as never;
	const marks = marksOf({ after: text, entries: [{ id: 's1', ...entry }], ids: new Set() });
	const body = { from: lp.preamble.length, to: text.length - lp.postamble.length };
	rebuildNow(view, marks, { text, map: lp.map, body, parse: (s: string) => parseLatexRegion(s, lp.preamble, lp.table) });
	return state.doc;
}

function blockSuggestions(doc: PMNode): string[] {
	const out: string[] = [];
	doc.descendants((n) => {
		if (n.isTextblock) out.push(`${n.textContent}|${JSON.stringify(n.attrs.suggest ?? {})}`);
	});
	return out;
}

it('a paragraph split with a word taken out at the break is drawn as that word, never as whole paragraphs', () => {
	const head = '\\documentclass{article}\n\\begin{document}\nThe cat sa';
	const text = `${head}\n\non the mat.\n\\end{document}\n`;
	const doc = built(text, { from: head.length, to: head.length + 2, restore: 't ' });
	expect(blockSuggestions(doc)).toEqual(['The cat sat |{"split":"s1"}', 'on the mat.|{}']);
});

it('a list item split in two is drawn as the break inside the item', () => {
	const head = '\\documentclass{article}\n\\begin{document}\n\\begin{itemize}\n\\item Second point ab';
	const text = `${head}\n\\item out the data\n\\end{itemize}\n\\end{document}\n`;
	const doc = built(text, { from: head.length, to: head.length + 7, restore: '' });
	expect(blockSuggestions(doc)).toEqual(['Second point ab|{"split":"s1"}', 'out the data|{}']);
});
