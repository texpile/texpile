// where a drag's head goes for what the pointer is over
import { Selection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import type { Node as PMNode, ResolvedPos } from 'prosemirror-model';
import type { CanvasHit, CaretPlace } from '../../contracts/geometryTypes';
import type { VisualView } from '../../contracts/viewTypes';
import { takesCaret } from '../../geometry/caretPolicy';

/** a drag's head: over a block drawn whole or past the text, that block's edge under the pointer. The nearest text caret
 *  there can lie lines above it, and the range jumped back and forth across what came between */
export function dragHead(hit: CanvasHit, doc?: PMNode): CaretPlace {
	const { target } = hit;
	// beside a chip line its nearest caret is in the block above it
	const besideLeaf = target.kind === 'margin' && !!doc?.nodeAt(hit.pos)?.isBlock && !!doc.nodeAt(hit.pos)?.isAtom;
	const edge =
		target.kind === 'leaf' ||
		target.kind === 'between' ||
		besideLeaf ||
		(target.kind === 'formula' && target.display) ||
		(target.kind === 'margin' && (target.side === 'above' || target.side === 'below'));
	return edge ? { pos: hit.pos, affinity: 1 } : hit.caret;
}

function cellOf($pos: ResolvedPos): PMNode | null {
	for (let depth = $pos.depth; depth > 0; depth--) if (/cell/.test($pos.node(depth).type.spec.tableRole ?? '')) return $pos.node(depth);
	return null;
}

/** prosemirror-tables takes a range that ends at the start of a cell's text, from outside the cell, for a triple click and
 *  selects the paragraph it began in: a drag stops at the last place before that cell, which shades the same */
export function beforeCellStart($anchor: ResolvedPos, $head: ResolvedPos): ResolvedPos {
	if ($head.parentOffset > 0 || !$head.parent.isTextblock) return $head;
	const cell = cellOf($head);
	if (!cell || cell === cellOf($anchor)) return $head;
	return Selection.findFrom($head.doc.resolve($head.before()), -1, true)?.$head ?? $head;
}

function textIn(view: VisualView, node: PMNode, from: number, index: number, dir: -1 | 1): number | null {
	if (node.inlineContent) return from;
	let pos = from;
	for (let i = index - (dir > 0 ? 0 : 1); dir > 0 ? i < node.childCount : i >= 0; i += dir) {
		const child = node.child(i);
		if (!child.isAtom || (child.inlineContent && takesCaret(view, dir > 0 ? pos : pos - child.nodeSize))) {
			const inner = textIn(view, child, pos + dir, dir < 0 ? child.childCount : 0, dir);
			if (inner !== null) return inner;
		}
		pos += child.nodeSize * dir;
	}
	return null;
}

/** TextSelection.between's search toward the anchor, entering a figure's caption: it passed every figure, so below the
 *  last one the range jumped back above them all */
export function textHeadToward(view: VisualView, $anchor: ResolvedPos, $head: ResolvedPos): ResolvedPos {
	if ($head.parent.inlineContent) return $head;
	const dir = $head.pos > $anchor.pos ? -1 : 1;
	for (let depth = $head.depth; depth >= 0; depth--) {
		const found =
			depth === $head.depth
				? textIn(view, $head.parent, $head.pos, $head.index(), dir)
				: textIn(
						view,
						$head.node(depth),
						dir < 0 ? $head.before(depth + 1) : $head.after(depth + 1),
						$head.index(depth) + (dir > 0 ? 1 : 0),
						dir
					);
		if (found !== null) return $head.doc.resolve(found);
	}
	return $head;
}

/** the text places either side of a node a drag selects whole: a block's are the text before and after it */
export function wholeNodeEnds(doc: PMNode, from: number, to: number): { from: number; to: number } {
	const $from = doc.resolve(from);
	if ($from.parent.inlineContent) return { from, to };
	const before = Selection.findFrom($from, -1, true)?.$head.pos ?? from;
	const after = Selection.findFrom(doc.resolve(to), 1, true)?.$head.pos ?? to;
	return { from: before, to: after };
}

function textAt(doc: PMNode, pos: number, dir: -1 | 1): number | null {
	return Selection.findFrom(doc.resolve(pos), dir, true)?.$head.pos ?? null;
}

function tableDepth($pos: ResolvedPos): number | null {
	for (let depth = $pos.depth; depth > 0; depth--) {
		if ($pos.node(depth).type.spec.tableRole !== 'table') continue;
		return depth > 1 && $pos.node(depth - 1).type.name === 'table_wrapper' ? depth - 1 : depth;
	}
	return null;
}

/** the text place beside a table, past any table right next to it; the table's own first or last where there is none */
function textBeside(doc: PMNode, edge: number, dir: -1 | 1): number | null {
	const found = textAt(doc, edge, dir);
	if (found === null) return null;
	const $found = doc.resolve(found);
	const depth = tableDepth($found);
	if (depth === null) return found;
	return textBeside(doc, dir < 0 ? $found.before(depth) : $found.after(depth), dir) ?? found;
}

/** the table around a place, caption too: its node's edges and the text places either side of it */
function tableAround(doc: PMNode, pos: number): { start: number; end: number; from: number; to: number } | null {
	const $pos = doc.resolve(pos);
	const depth = tableDepth($pos);
	if (depth === null) return null;
	const start = $pos.before(depth);
	const end = $pos.after(depth);
	const from = textBeside(doc, start, -1) ?? textAt(doc, start, 1) ?? pos;
	// with no text after it, the table's own end: a range ending at the start of an empty cell collapses
	return { start, end, from, to: textBeside(doc, end, 1) ?? end };
}

/** a drag from a cell to past its table: the table whole, which the drag goes on from */
export function tableLeftBy(doc: PMNode, anchor: number, head: number): { from: number; to: number } | null {
	const table = tableAround(doc, anchor);
	if (!table || (head > table.start && head < table.end)) return null;
	return { from: table.from, to: table.to };
}

function cellAt(doc: PMNode, pos: number): number | null {
	const $pos = doc.resolve(pos);
	for (let depth = $pos.depth; depth > 0; depth--) if (/cell/.test($pos.node(depth).type.spec.tableRole ?? '')) return $pos.before(depth);
	return null;
}

/** a drag from a cell that left its table and came back into it: the drag in the table again */
export function tableReentered(doc: PMNode, anchor: number, head: number): boolean {
	const table = tableAround(doc, anchor);
	return !!table && head > table.start && head < table.end && cellAt(doc, head) !== null;
}

/** a drag between two cells of one table: the cells, as prosemirror-tables' own cell drag selects them */
export function cellsBetween(doc: PMNode, anchor: number, head: number): CellSelection | null {
	const from = cellAt(doc, anchor);
	const to = cellAt(doc, head);
	if (from === null || to === null || from === to) return null;
	const table = tableAround(doc, anchor);
	if (!table || to < table.start || to > table.end) return null;
	return CellSelection.create(doc, from, to);
}

function gridDepth($pos: ResolvedPos): number | null {
	for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).type.spec.tableRole === 'table') return depth;
	return null;
}

/** a drag's text head that went back into a table from beyond it stays past the table, the end the range had */
export function headPastTable(anchor: number, head: number, $found: ResolvedPos): ResolvedPos {
	const grid = gridDepth($found);
	if (grid === null || (anchor > $found.before(grid) && anchor < $found.after(grid))) return $found;
	const depth = tableDepth($found)!;
	const pos = head > anchor ? Math.max($found.after(depth), head) : Math.min($found.before(depth), head);
	return $found.doc.resolve(pos);
}

/** a drag from outside a table that reaches into it takes the whole table, so a delete never leaves part of one */
export function pastReachedTable(doc: PMNode, anchor: number, head: CaretPlace): CaretPlace {
	const table = tableAround(doc, head.pos);
	if (!table || (anchor >= table.start && anchor <= table.end)) return head;
	return { pos: head.pos > anchor ? table.to : table.from, affinity: 1 };
}
