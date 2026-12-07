// a pipe table's alignments are its delimiter row, one per column, kept on the table as its colspec: they
// follow their columns when one is put in or taken out, as the cells do
import { Plugin } from 'prosemirror-state';
import { Mapping } from 'prosemirror-transform';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { TableMap } from 'prosemirror-tables';
import type { Node as PMNode } from 'prosemirror-model';
import type { CellAlign, TableRuleSpec } from '$lib/editor/visual/extensions/table/rules/tableRules';
import { typedInParagraph } from '$lib/editor/visual/extensions/nodeNumbers';

function isTable(node: PMNode | null | undefined): node is PMNode {
	return node?.type.spec.tableRole === 'table';
}

/** where each old column's cells went in the new table, read through the mapping */
function movedSpec(oldTable: PMNode, oldStart: number, newTable: PMNode, newStart: number, mapping: Mapping): string[] {
	const spec = String(oldTable.attrs.colspec).split('|');
	const before = TableMap.get(oldTable);
	const after = TableMap.get(newTable);
	const out = Array<string>(after.width).fill(' --- ');
	for (let col = 0; col < before.width; col++) {
		for (let row = 0; row < before.height; row++) {
			const moved = mapping.mapResult(oldStart + before.map[row * before.width + col], 1);
			if (moved.deleted) continue;
			const at = after.map.indexOf(moved.pos - newStart);
			if (at >= 0) out[at % after.width] = spec[col] || ' --- ';
			break;
		}
	}
	return out;
}

function sideOf(delimiter: string | undefined): CellAlign | null {
	const left = delimiter?.trim().startsWith(':');
	const right = delimiter?.trim().endsWith(':');
	return left && right ? 'center' : right ? 'right' : left ? 'left' : null;
}

/** each cell set to its column's side, read by the canvas cell view as a table's printed edges are */
function sideDecorations(doc: PMNode): DecorationSet {
	const out: Decoration[] = [];
	doc.descendants((table, pos) => {
		if (table.type.spec.tableRole !== 'table') return !table.isTextblock;
		const spec = String(table.attrs.colspec ?? '').split('|');
		if (!spec.some(sideOf)) return false;
		const map = TableMap.get(table);
		for (const at of new Set(map.map)) {
			const side = sideOf(spec[map.colCount(at)]);
			if (!side) continue;
			const from = pos + 1 + at;
			const edges: TableRuleSpec = { edgeTop: null, edgeBottom: null, edgeLeft: null, edgeRight: null, edgeAlign: side };
			out.push(Decoration.node(from, from + table.nodeAt(at)!.nodeSize, {}, edges));
		}
		return false;
	});
	return out.length ? DecorationSet.create(doc, out) : DecorationSet.empty;
}

export const tableAlignment: Plugin<DecorationSet> = new Plugin<DecorationSet>({
	decorateDetached: sideDecorations,
	state: {
		init: (_config, state) => sideDecorations(state.doc),
		apply: (tr, old) => (!tr.docChanged ? old : typedInParagraph(tr) ? old.map(tr.mapping, tr.doc) : sideDecorations(tr.doc))
	},
	props: { decorations: (state) => tableAlignment.getState(state) },
	appendTransaction(trs, oldState, state) {
		if (!trs.some((t) => t.docChanged)) return null;
		const mapping = new Mapping();
		for (const t of trs) mapping.appendMapping(t.mapping);
		const tr = state.tr;
		oldState.doc.descendants((oldTable, pos) => {
			if (!isTable(oldTable)) return true;
			if (!oldTable.attrs.colspec) return false;
			const moved = mapping.mapResult(pos, 1);
			const newTable = state.doc.nodeAt(moved.pos);
			if (moved.deleted || !isTable(newTable) || TableMap.get(newTable).width === TableMap.get(oldTable).width) return false;
			const colspec = movedSpec(oldTable, pos + 1, newTable, moved.pos + 1, mapping).join('|');
			if (colspec !== newTable.attrs.colspec) tr.setNodeMarkup(moved.pos, undefined, { ...newTable.attrs, colspec });
			return false;
		});
		return tr.docChanged ? tr : null;
	}
});
