import { NodeSelection, type EditorState, type Transaction } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import { caretAfterDelete } from './extensions/blockHandle/caretAfterDelete';

// every cell, which is what the handle's selection of a table turns into: the table goes, with its caption and notes
function wholeTableOf(sel: CellSelection): { from: number; to: number } | null {
	if (!sel.isRowSelection() || !sel.isColSelection()) return null;
	const $cell = sel.$anchorCell;
	const depth = $cell.depth - 1;
	const outer = depth > 1 && $cell.node(depth - 1).type.name === 'table_wrapper' ? depth - 1 : depth;
	return { from: $cell.before(outer), to: $cell.after(outer) };
}

export function deleteSelectedTable(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
	const table = state.selection instanceof CellSelection ? wholeTableOf(state.selection) : null;
	if (!table) return false;
	const tr = state.tr.delete(table.from, table.to);
	dispatch?.(tr.setSelection(caretAfterDelete(tr.doc, table.from)).scrollIntoView());
	return true;
}

// a top-level block or a list item, as the block handle selects it
export function deleteSelectedBlock(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
	const sel = state.selection;
	if (!(sel instanceof NodeSelection) || !sel.node.isBlock) return false;
	if (sel.$from.depth > 0 && sel.node.type.name !== 'list') return false;
	const tr = state.tr.deleteSelection();
	if (!tr.docChanged) return false;
	dispatch?.(tr.setSelection(caretAfterDelete(tr.doc, sel.from)).scrollIntoView());
	return true;
}
