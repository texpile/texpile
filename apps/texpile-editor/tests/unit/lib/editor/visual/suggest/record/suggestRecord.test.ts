import { expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, NodeSelection, TextSelection } from 'prosemirror-state';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { recordTransaction } from '$lib/editor/visual/suggest/record/suggestRecord';

const setup = { mode: () => 'suggesting' as const, mine: () => true, newId: () => 's1' };

function deleteRange(text: string, from: string, to: string): { caret: number; start: number } {
	const doc = parseLatexFile(`\\begin{document}\n${text}\n\\end{document}\n`).doc;
	const at = (s: string) => {
		let found = -1;
		doc.descendants((n, pos) => {
			if (found < 0 && n.isText && n.text!.includes(s)) found = pos + n.text!.indexOf(s);
		});
		return found;
	};
	const start = at(from);
	const state = EditorState.create({ doc, selection: TextSelection.create(doc, start, at(to) + to.length) });
	const next = state.apply(recordTransaction(state, state.tr.deleteSelection(), setup));
	return { caret: next.selection.head, start };
}

it('puts the caret before the words a deleted range struck', () => {
	const r = deleteRange('Natural Pile documents are continuous at the sentence level.', 'documents', 'continuous');
	expect(r.caret).toBe(r.start);
});

it('puts the caret before a deleted range that crosses paragraphs', () => {
	const r = deleteRange('First words here.\n\nSecond words here.', 'words here.', 'Second');
	expect(r.caret).toBe(r.start);
});

/** writes the node at `find` whole, as a formula field or a raw editor does, with `edit` applied to its text */
function rewrite(state: EditorState, find: (n: PMNode) => boolean, edit: (t: string) => string): EditorState {
	let pos = -1;
	state.doc.descendants((n, p) => {
		if (pos < 0 && find(n) && !n.marks.some((m) => m.type.name === 'suggest_removed') && !n.attrs.suggest?.removed) pos = p;
		return pos < 0;
	});
	const node = state.doc.nodeAt(pos)!;
	const next = node.type.create(node.attrs, state.schema.text(edit(node.textContent)), node.marks);
	return state.apply(recordTransaction(state, state.tr.replaceWith(pos, pos + node.nodeSize, next), setup));
}

function kinds(doc: PMNode, type: string): string[] {
	const out: string[] = [];
	doc.descendants((n) => {
		if (n.type.name !== type) return true;
		const mark = n.marks.find((m) => m.type.name.startsWith('suggest_'));
		out.push(
			n.attrs.suggest?.removed || mark?.type.name === 'suggest_removed' ? 'removed' : n.attrs.suggest?.added || mark ? 'added' : 'live'
		);
		return false;
	});
	return out;
}

it('keeps one old and one new copy of a chip or a block written whole on every keystroke', () => {
	const doc = parseLatexFile(
		'\\begin{document}\n\\myparagraph{Hidden States.} Words.\n\n% \\begin{figure}[t]\n% \\end{figure}\n\\end{document}\n'
	).doc;
	let state = EditorState.create({ doc });
	for (const ch of 'ab') {
		state = rewrite(
			state,
			(n) => n.type.name === 'inline_latex',
			(t) => t.replace('.}', `${ch}.}`)
		);
		state = rewrite(
			state,
			(n) => n.type.name === 'raw_latex',
			(t) => t.slice(0, t.indexOf(']')) + ch + t.slice(t.indexOf(']'))
		);
	}
	expect(kinds(state.doc, 'inline_latex')).toEqual(['removed', 'added']);
	expect(kinds(state.doc, 'raw_latex')).toEqual(['removed', 'added']);
});

it('marks a block moved by the block handle as put in where it lands', () => {
	const doc = parseLatexFile('\\begin{document}\nFirst words.\n\nSecond words.\n\nClosing words.\n\\end{document}\n').doc;
	let from = -1;
	doc.forEach((n, pos) => {
		if (n.textContent.startsWith('Closing')) from = pos;
	});
	const node = doc.nodeAt(from)!;
	const state = EditorState.create({ doc });
	const next = state.apply(recordTransaction(state, state.tr.delete(from, from + node.nodeSize).insert(0, node), setup));
	const blocks: string[] = [];
	next.doc.forEach((n) => blocks.push(`${n.attrs.suggest?.added ? '+' : n.attrs.suggest?.removed ? '-' : ''}${n.textContent}`));
	expect(blocks).toEqual(['+Closing words.', 'First words.', 'Second words.', '-Closing words.']);
});

it('keeps the edited inline formula selected, so its field stays open for the next key', () => {
	const doc = parseLatexFile('\\begin{document}\nAt $\\tau=1$ here.\n\\end{document}\n').doc;
	let state = EditorState.create({ doc });
	for (const ch of 'qr') {
		let pos = -1;
		state.doc.descendants((n, p) => {
			if (pos < 0 && n.type.name === 'inline_math' && !n.marks.some((m) => m.type.name === 'suggest_removed')) pos = p;
			return pos < 0;
		});
		const node = state.doc.nodeAt(pos)!;
		const next = node.type.create(node.attrs, state.schema.text(`${node.textContent}${ch}`), node.marks);
		const tr = state.tr.replaceWith(pos, pos + node.nodeSize, next);
		state = state.apply(recordTransaction(state, tr.setSelection(TextSelection.create(tr.doc, pos + 1)), setup));
		const selected = state.doc.nodeAt(state.selection.from);
		expect(state.selection instanceof NodeSelection && selected?.textContent).toBe(next.textContent);
	}
	expect(kinds(state.doc, 'inline_math')).toEqual(['removed', 'added']);
});

it('marks a citation whose settings changed as the chip alone, its paragraph untouched', () => {
	const doc = parseLatexFile('\\begin{document}\nWords before \\citep{a,b} and after.\n\\end{document}\n').doc;
	let pos = -1;
	doc.descendants((n, p) => {
		if (n.type.name === 'citation') pos = p;
	});
	const state = EditorState.create({ doc });
	const node = doc.nodeAt(pos)!;
	const next = state.apply(recordTransaction(state, state.tr.setNodeMarkup(pos, null, { ...node.attrs, postnote: '1' }), setup));
	expect(kinds(next.doc, 'citation')).toEqual(['removed', 'added']);
	expect(kinds(next.doc, 'paragraph')).toEqual(['live']);
});
