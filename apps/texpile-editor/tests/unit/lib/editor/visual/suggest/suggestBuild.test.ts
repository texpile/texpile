import { expect, it } from 'vitest';
import { parseLatexFile, parseLatexRegion } from '$lib/workspace/latexRoundtrip';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { buildSuggestions } from '$lib/editor/visual/suggest/suggestBuild';
import { marksOf } from '$lib/editor/visual/suggest/suggestRebuild';
import { suggestionSpans } from '$lib/editor/visual/suggest/suggestView';
import { mapToEditor, rememberOldVersion, stripSuggestions } from '$lib/editor/visual/suggest/suggestStrip';
import { suggestionsInDoc, type DocSuggestion } from '$lib/editor/visual/suggest/record/suggestEntries';
import { REMOVED } from '$lib/editor/visual/suggest/suggestSchema';
import { writeVisualFile } from '$lib/workspace/suggestions/visualWrite';
import { EditorState } from 'prosemirror-state';

/** the file as the editor draws it with these suggestions in its log */
function drawnFromLog(text: string, entries: DocSuggestion[]) {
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
	if (built.now) rememberOldVersion(built.now, built.old);
	function place(words: string): number {
		let at = -1;
		state.doc.descendants((n, pos) => {
			if (at < 0 && n.isText && n.text!.includes(words)) at = pos + n.text!.indexOf(words);
		});
		return at;
	}
	return { lp, built, state, place };
}

it('a suggestion a neighbour drawn as whole blocks takes in is listed as not in this view', () => {
	const head = '\\documentclass{article}\n\\begin{document}\nWe add the method';
	const text = `${head}quation}\na=b\n\\end{equation}\nThe weights $w2$ specify it.\n\\end{document}\n`;
	const at = text.indexOf('$w2$') + 2;
	const { state, built } = drawnFromLog(text, [
		{ id: 'a', from: head.length - 'the method'.length, to: head.length, restore: ':\n\\begin{e' },
		{ id: 'b', from: at, to: at + 1, restore: '' }
	]);
	const drawn = new Set(suggestionSpans(state.doc).map((s) => s.id));
	for (const id of ['a', 'b']) expect(drawn.has(id) || built.hidden.has(id), id).toBe(true);
});

it('an edit in a list item drawn from the log keeps the indentation of its list', () => {
	const items = '\\begin{itemize}\n\t\\item First stands alone.\n\t\\item Second.\n\\end{itemize}';
	const text = `\\documentclass{article}\n\\begin{document}\nHello.\n\n${items}\n\\end{document}\n`;
	const at = text.indexOf(' alone');
	const { lp, built, state, place } = drawnFromLog(text, [{ id: 'a', from: at, to: at + 6, restore: '' }]);
	const word = place('stands');
	const { doc } = state.apply(state.tr.delete(word + 4, word + 6));
	adoptParse(doc, built.now!);
	expect(writeVisualFile('tex', lp, doc).text).toBe(text.replace('stands', 'stan'));
});

it("words struck right beside someone else's suggestion are read as their own suggestion", () => {
	const text = '\\documentclass{article}\n\\begin{document}\nIt talks fjord about it.\n\nEnd the pa here.\n\\end{document}\n';
	const ins = text.indexOf('fjord ');
	const cut = text.indexOf('the pa') + 6;
	const { lp, built, state, place } = drawnFromLog(text, [
		{ id: 'ann', from: ins, to: ins + 6, restore: '' },
		{ id: 'ann2', from: cut, to: cut, restore: 'per' }
	]);
	const about = place('about');
	const pa = place('the pa') + 4;
	const removed = state.schema.marks[REMOVED];
	const { doc } = state.apply(
		state.tr.addMark(about, about + 5, removed.create({ id: 'ben' })).addMark(pa, pa + 2, removed.create({ id: 'ben2' }))
	);
	adoptParse(doc, built.now!);
	const stripped = stripSuggestions(doc, 'old');
	const old = writeVisualFile('tex', lp, stripped.doc);
	const { entries } = suggestionsInDoc(doc, writeVisualFile('tex', lp, doc), { text: old.text, map: mapToEditor(old.map, stripped) });
	expect(entries.map((e) => [e.id, e.restore])).toEqual([
		['ann', ''],
		['ben', 'about'],
		['ben2', 'pa'],
		['ann2', 'per']
	]);
});

it('added words beside words that begin alike keep their own letters, each under its own suggestion', () => {
	const text = '\\documentclass{article}\n\\begin{document}\nThe offline sugg later sugg opens at dawn.\n\\end{document}\n';
	const one = text.indexOf('offline');
	const two = text.indexOf('later');
	const { state } = drawnFromLog(text, [
		{ id: 'ann', from: one, to: two, restore: '' },
		{ id: 'ben', from: two, to: text.indexOf('opens'), restore: '' }
	]);
	expect(suggestionSpans(state.doc).map((s) => [s.id, state.doc.textBetween(s.from, s.to)])).toEqual([
		['ann', 'offline sugg '],
		['ben', 'later sugg ']
	]);
});
