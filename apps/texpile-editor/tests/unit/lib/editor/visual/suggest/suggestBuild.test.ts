import { expect, it } from 'vitest';
import { parseLatexFile, parseLatexRegion } from '$lib/workspace/latexRoundtrip';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { buildSuggestions } from '$lib/editor/visual/suggest/suggestBuild';
import { marksOf } from '$lib/editor/visual/suggest/suggestRebuild';
import { suggestionSpans } from '$lib/editor/visual/suggest/suggestView';
import { EditorState } from 'prosemirror-state';

it('a suggestion a neighbour drawn as whole blocks takes in is listed as not in this view', () => {
	const head = '\\documentclass{article}\n\\begin{document}\nWe add the method';
	const text = `${head}quation}\na=b\n\\end{equation}\nThe weights $w2$ specify it.\n\\end{document}\n`;
	const at = text.indexOf('$w2$') + 2;
	const entries = [
		{ id: 'a', from: head.length - 'the method'.length, to: head.length, restore: ':\n\\begin{e' },
		{ id: 'b', from: at, to: at + 1, restore: '' }
	];
	const lp = parseLatexFile(text);
	adoptParse(lp.doc, lp.origins);
	const marks = marksOf({ after: text, entries, ids: new Set() });
	const body = { from: lp.preamble.length, to: text.length - lp.postamble.length };
	const built = buildSuggestions(lp.doc, marks, {
		text,
		map: lp.map,
		body,
		parse: (s: string) => parseLatexRegion(s, lp.preamble, lp.table)
	});
	let state = EditorState.create({ doc: lp.doc });
	for (const r of [...built.replacements].sort((x, y) => y.from - x.from)) state = state.apply(state.tr.replaceWith(r.from, r.to, r.nodes));
	const drawn = new Set(suggestionSpans(state.doc).map((s) => s.id));
	for (const id of ['a', 'b']) expect(drawn.has(id) || built.hidden.has(id), id).toBe(true);
});
