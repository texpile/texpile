import { expect, it } from 'vitest';
import { EditorState, NodeSelection, TextSelection, type Transaction } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { parseLatexFile, parseLatexRegion } from '$lib/workspace/latexRoundtrip';
import { recordTransaction } from '$lib/editor/visual/suggest/record/suggestRecord';
import { writeVisualFile, noteRecordedSuggestions } from '$lib/workspace/suggestions/visualWrite';
import { marksOf, rebuildNow } from '$lib/editor/visual/suggest/suggestRebuild';
import { takeVisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { suggestionsWritten } from '$lib/editor/visual/suggest/suggestWrite';
import { latexRegionParser } from '$lib/workspace/regionParse/regionParseClient';

const FILE =
	'\\documentclass{article}\n\\begin{document}\nWe observe that past activations recover a fraction of the error.\n\\end{document}\n';

it('typing over a selection logs the old words and the typed ones as they were marked', () => {
	const lp = parseLatexFile(FILE);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	let from = -1;
	state.doc.descendants((n, pos) => {
		if (from < 0 && n.isText && n.text!.includes('past activations')) from = pos + n.text!.indexOf('past activations');
	});
	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, from + 'past activations'.length)));
	let n = 0;
	const setup = { mode: () => 'suggesting' as const, mine: () => true, newId: () => `s${++n}` };
	let text = FILE;
	let entries: { from: number; to: number; restore: string }[] = [];
	for (const ch of 'past usually activations') {
		state = state.apply(recordTransaction(state, state.tr.insertText(ch), setup));
		const now = writeVisualFile('tex', lp as never, state.doc);
		entries = (noteRecordedSuggestions('tex', lp as never, state.doc, now), takeVisualSuggestions()!.read()!.entries);
		text = now.text;
	}
	expect(text).toContain('We observe that past usually activations recover');
	expect(entries.map((e) => [text.slice(e.from, e.to), e.restore])).toEqual([['past usually activations', 'past activations']]);
	// what the file and its log build writes the same file
	const rebuilt = parseLatexFile(text);
	adoptParse(rebuilt.doc, rebuilt.origins);
	let built = EditorState.create({ doc: rebuilt.doc });
	const view = {
		get state() {
			return built;
		},
		dispatch: (tr: never) => (built = built.apply(tr)),
		isDestroyed: false
	} as never;
	const marks = marksOf({ after: text, entries: entries.map((e, i) => ({ id: `s${i}`, ...e })), ids: new Set() });
	rebuildNow(view, marks, {
		text,
		map: rebuilt.map,
		body: { from: rebuilt.preamble.length, to: text.length - rebuilt.postamble.length },
		parse: (s: string) => parseLatexRegion(s, rebuilt.preamble, rebuilt.table)
	});
	expect(writeVisualFile('tex', rebuilt as never, built.doc).text).toBe(text);
});

it('a list item turned into a paragraph logs its own lines, not the whole list', () => {
	const file =
		'\\documentclass{article}\n\\begin{document}\nIntro.\n\n\\begin{itemize}\n\\item First point\n\\item Second point\n\\end{itemize}\n\\end{document}\n';
	const lp = parseLatexFile(file);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	let item = -1;
	state.doc.forEach((n, pos) => {
		if (item < 0 && n.textContent === 'First point') item = pos;
	});
	const node = state.doc.nodeAt(item)!;
	const setup = { mode: () => 'suggesting' as const, mine: () => true, newId: () => 's1' };
	state = state.apply(recordTransaction(state, state.tr.replaceWith(item, item + node.nodeSize, node.firstChild!), setup));
	const now = writeVisualFile('tex', lp as never, state.doc);
	const [entry] = suggestionsWritten(state.doc, now, (d) => writeVisualFile('tex', lp as never, d)).entries;
	expect([now.text.slice(entry.from, entry.to), entry.restore]).toEqual([
		'First point\n\n\\begin{itemize}\n',
		'\\begin{itemize}\n\\item First point\n'
	]);
});

const TITLED =
	'\\documentclass{article}\n\\title{On Engines}\n\\author{Ada Lovelace}\n\\newcommand{\\R}{\\mathbb{R}}\n\\date{December 2026}\n\\begin{document}\n\\maketitle\nWords.\n\\end{document}\n';

function blockAt(doc: PMNode, index: number): number {
	let at = -1;
	doc.forEach((_node, pos, i) => {
		if (i === index) at = pos;
	});
	return at;
}

it('a title command edited and one deleted are logged in the preamble and drawn again from the log', () => {
	const lp = parseLatexFile(TITLED);
	adoptParse(lp.doc, lp.origins);
	let state = EditorState.create({ doc: lp.doc });
	let n = 0;
	const setup = { mode: () => 'suggesting' as const, mine: () => true, newId: () => `s${++n}` };
	let text = TITLED;
	let entries: { from: number; to: number; restore: string }[] = [];
	function record(tr: Transaction) {
		state = state.apply(recordTransaction(state, tr, setup));
		const now = writeVisualFile('tex', lp as never, state.doc);
		entries = (noteRecordedSuggestions('tex', lp as never, state.doc, now), takeVisualSuggestions()!.read()!.entries);
		text = now.text;
	}
	const date = blockAt(state.doc, 2);
	record(state.tr.replaceWith(date + 1, date + state.doc.nodeAt(date)!.nodeSize - 1, state.schema.text('\\date{May 2027}')));
	state = state.apply(state.tr.setSelection(NodeSelection.create(state.doc, blockAt(state.doc, 1))));
	record(state.tr.deleteSelection());
	expect(text).toBe(TITLED.replace('\\author{Ada Lovelace}\n', '').replace('December 2026', 'May 2027'));
	expect(entries.map((e) => [text.slice(e.from, e.to), e.restore])).toEqual([
		['', '\\author{Ada Lovelace}\n'],
		['May 2027', 'December 2026']
	]);
	const rebuilt = parseLatexFile(text);
	adoptParse(rebuilt.doc, rebuilt.origins);
	let built = EditorState.create({ doc: rebuilt.doc });
	const view = {
		get state() {
			return built;
		},
		dispatch: (tr: never) => (built = built.apply(tr)),
		isDestroyed: false
	} as never;
	const marks = marksOf({ after: text, entries: entries.map((e, i) => ({ id: `s${i}`, ...e })), ids: new Set() });
	const hidden = rebuildNow(view, marks, {
		text,
		map: rebuilt.map,
		body: { from: rebuilt.preamble.length, to: text.length - rebuilt.postamble.length },
		parse: latexRegionParser(rebuilt.preamble, rebuilt.table, () => rebuilt.table)
	});
	expect(hidden.size).toBe(0);
	const drawn: string[] = [];
	built.doc.forEach((block) => block.attrs.suggest && drawn.push(`${Object.keys(block.attrs.suggest)[0]} ${block.textContent}`));
	expect(drawn).toEqual(['removed \\author{Ada Lovelace}', 'removed \\date{December 2026}', 'added \\date{May 2027}']);
	expect(writeVisualFile('tex', rebuilt as never, built.doc).text).toBe(text);
});
