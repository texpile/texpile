import { expect, it } from 'vitest';
import { EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { numbersKeptOnRebuilt } from '$lib/editor/visual/extensions/nodeNumbers';

const TEX = '\\documentclass{article}\n\\begin{document}\n\\section{One}\nSome words here.\n\\section{Two}\nMore.\n\\end{document}\n';

// a suggestion drawn again rebuilds its heading, whose number went blank until the next count (Louis, 2026-12-10)
it('keeps the number on a heading rebuilt in place', () => {
	const state = EditorState.create({ doc: parseLatexFile(TEX).doc });
	let at = -1;
	state.doc.forEach((node, pos) => {
		if (node.textContent === 'Two') at = pos;
	});
	const old = state.doc.nodeAt(at)!;
	const set = DecorationSet.create(state.doc, [Decoration.node(at, at + old.nodeSize, { 'data-number': '2' }, { numbers: ['2'] })]);
	const tr = state.tr.replaceWith(at, at + old.nodeSize, old.type.create(old.attrs, old.content));
	expect(set.map(tr.mapping, tr.doc).find()).toEqual([]);
	expect(
		numbersKeptOnRebuilt(set, tr)
			.find()
			.map((d) => [d.from, d.to, d.spec.numbers])
	).toEqual([[at, at + old.nodeSize, ['2']]]);
});
