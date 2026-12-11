import { expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { tableEditing } from 'prosemirror-tables';
import { schema } from '$lib/languages/latex/schema/latexPMSchema';
import {
	beforeCellStart,
	cellsBetween,
	dragHead,
	headPastTable,
	tableLeftBy,
	tableReentered
} from '$lib/editor/canvas/interaction/pointer/dragHeads';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import type { CanvasHit } from '$lib/editor/canvas';

const N = schema.nodes;
const cell = (text: string) => N.table_cell.create(null, N.paragraph.create(null, schema.text(text)));

// a drag from the paragraph into the table flashed the whole paragraph each time the head met a cell's start
it('stops a drag short of a cell start, which the table plugin would turn into the first paragraph', () => {
	const doc = N.doc.create(null, [
		N.paragraph.create(null, schema.text('words before the table')),
		N.table.create(null, [N.table_row.create(null, [cell('one'), cell('two')])])
	]);
	let state = EditorState.create({ doc, plugins: [tableEditing()] });
	let twoStart = 0;
	doc.descendants((node, pos) => {
		if (node.isText && node.text === 'two') twoStart = pos;
	});
	const $head = beforeCellStart(doc.resolve(3), doc.resolve(twoStart));
	expect($head.parent.textContent).toBe('one');
	state = state.apply(state.tr.setSelection(TextSelection.between(doc.resolve(3), $head)));
	expect(state.selection.anchor).toBe(3);
});

// over a figure or display the nearest text caret lay lines above the pointer, and the range jumped back across it
it('puts the head on the edge of a block drawn whole, and on the caret over text', () => {
	const caret = { pos: 7, affinity: 1 } as const;
	expect(dragHead({ pos: 40, inside: 20, caret, target: { kind: 'leaf', pos: 20, policy: 'atom' } } as unknown as CanvasHit)).toEqual({
		pos: 40,
		affinity: 1
	});
	expect(dragHead({ pos: 9, inside: 1, caret, target: { kind: 'text', textblock: 0 } } as unknown as CanvasHit)).toBe(caret);
});

const EMPTY_TABLE =
	'\\documentclass{article}\n\\begin{document}\n\\begin{table}\n\\caption{Table caption}\n\\begin{tabular}{cc}\n & \\\\\n & \n\\end{tabular}\n\\end{table}\n\n\\input{sections/elsewhere}\n\\end{document}\n';

function emptyCells(doc: ReturnType<typeof parseLatexFile>['doc']): number[] {
	const cells: number[] = [];
	doc.descendants((node, pos) => {
		if (node.type.spec.tableRole === 'cell') cells.push(pos + 2);
	});
	return cells;
}

// an empty table with only an \input after it: a drag from a cell onto the chip showed no selection, then the caption alone
it('keeps a drag past an empty table on the table, with nothing but a chip after it', () => {
	const { doc } = parseLatexFile(EMPTY_TABLE);
	const state = EditorState.create({ doc, plugins: [tableEditing()] });
	const cells = emptyCells(doc);
	const chip = doc.content.size - doc.lastChild!.nodeSize;
	const range = tableLeftBy(doc, cells[2], chip)!;
	expect(range).toEqual({ from: 2, to: chip });
	const $head = headPastTable(range.from, doc.content.size, doc.resolve(cells[3]));
	const next = state.apply(state.tr.setSelection(TextSelection.create(doc, range.from, $head.pos)));
	expect([next.selection.from, next.selection.to]).toEqual([2, doc.content.size]);
});

it('takes the cells again when a drag that left the table comes back into it', () => {
	const { doc } = parseLatexFile(EMPTY_TABLE);
	const cells = emptyCells(doc);
	expect(tableReentered(doc, cells[0], cells[3])).toBe(true);
	expect(tableReentered(doc, cells[0], doc.content.size)).toBe(false);
	expect(cellsBetween(doc, cells[0], cells[3])?.ranges).toHaveLength(4);
	expect(cellsBetween(doc, cells[0], cells[0])).toBeNull();
});
