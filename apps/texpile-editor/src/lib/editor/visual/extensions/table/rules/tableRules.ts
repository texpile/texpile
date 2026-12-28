// marks every cell of a table with the rules it prints and the side its text is set to, and the table the caret is in.
// What a table prints is the language's to say (`TableLook`)
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { Node } from 'prosemirror-model';
import { TableMap } from 'prosemirror-tables';
import { typedInParagraph } from '$lib/editor/visual/extensions/nodeNumbers';

export type RuleWeight = 'light' | 'heavy' | 'double';
export type CellAlign = 'left' | 'center' | 'right';
/** the ends a rule stops short of, as booktabs trims a \cmidrule(lr) */
export type RuleTrim = 'start' | 'end' | 'both';
/** align: null for a cell that takes the side of the text around it */
export type CellEdges = {
	top: RuleWeight | null;
	bottom: RuleWeight | null;
	left: RuleWeight | null;
	right: RuleWeight | null;
	align: CellAlign | null;
	topTrim?: RuleTrim;
	bottomTrim?: RuleTrim;
	/** the cells below draw the rule under this one */
	bottomBelow?: boolean;
	/** a CSS color the cell is filled with */
	fill?: string;
	/** the space either side of the cell's text, a CSS length */
	padX?: string;
};

export type TableLook = {
	/** each cell's edges and alignment by the cell's offset inside the table; `inFloat`: the table stands in a table float or figure */
	edgesOf(table: Node, inFloat: boolean): Map<number, CellEdges>;
	/** the table states a width and fills it; any other is as wide as its cells */
	fillsWidth(table: Node): boolean;
	/** the side the blocks around a table as wide as its cells put it on, innermost first; a float centers it */
	sideIn(holders: readonly Node[]): CellAlign | null;
	/** the choice the table's lines amount to, or null when they are a pattern of its own */
	linesOf(table: Node): TableLines | null;
	/** gives the table at `pos` every line, the three of a formal table, or none */
	setLines(view: EditorView, pos: number, lines: TableLines): void;
	/** the table's text size against the body's, from a size switch the blocks around it make (\footnotesize) */
	scaleIn?(holders: readonly Node[]): number | null;
	/** the space either side of a cell's text the blocks around the table set (\tabcolsep), a CSS length */
	cellPadIn?(holders: readonly Node[]): string | null;
};

/** formal: a rule over the table, one under its first row and one under the table, as booktabs sets them */
export type TableLines = 'formal' | 'all' | 'none';

const tableRulesKey = new PluginKey<DecorationSet>('tableRules');

/** what the editor's language says its tables print, for the table settings */
export function tableLookOf(state: EditorState): TableLook | null {
	return (tableRulesKey.get(state)?.spec as { look?: TableLook } | undefined)?.look ?? null;
}

/** all: every row and column boundary is ruled. formal: no bars, the table closed above and below, and at most its other rows parted here and there */
export function linesOfEdges(table: Node, edges: ReadonlyMap<number, CellEdges>): TableLines | null {
	if (edges.size === 0) return null;
	const map = TableMap.get(table);
	const cells = [...edges].map(([at, e]) => ({ e, rect: map.findCell(at) }));
	const bars = cells.some(({ e }) => e.left || e.right);
	if (!bars && cells.every(({ e }) => !e.top && !e.bottom)) return 'none';
	const everyRow = cells.every(({ e }) => e.top && e.bottom);
	// border by border a cell shares its left edge with the cell before it, which a multicolumn leaves to that cell
	if (bars) return everyRow && cells.every(({ e, rect }) => e.right && (rect.left > 0 || e.left)) ? 'all' : null;
	const closed = cells.every(({ e, rect }) => (rect.top > 0 || e.top) && (rect.bottom < map.height || e.bottom));
	return closed && (!everyRow || map.height <= 2) ? 'formal' : null;
}

type Mark = { from: number; to: number; cls: string; spec: TableRuleSpec };

/** what the canvas grid and cell views read off their node decorations; flat so a decoration set compares equal when nothing changed */
export type TableRuleSpec = Partial<
	{ fillsWidth: boolean; side: CellAlign; scale: number } & { [K in keyof CellEdges as `edge${Capitalize<K>}`]: CellEdges[K] }
>;

const WEIGHTS: RuleWeight[] = ['light', 'double', 'heavy'];

export function heavierRule(a: RuleWeight | null, b: RuleWeight | null): RuleWeight | null {
	if (!a || !b) return a ?? b;
	return WEIGHTS.indexOf(a) >= WEIGHTS.indexOf(b) ? a : b;
}

function ruleSpecOf(edges: CellEdges): TableRuleSpec {
	return {
		edgeTop: edges.top,
		edgeBottom: edges.bottom,
		edgeLeft: edges.left,
		edgeRight: edges.right,
		edgeAlign: edges.align,
		edgeTopTrim: edges.topTrim,
		edgeBottomTrim: edges.bottomTrim,
		edgeBottomBelow: edges.bottomBelow,
		edgeFill: edges.fill,
		edgePadX: edges.padX
	};
}

function withScale(scale: number | null): { scale?: number } {
	return scale === null || scale === 1 ? {} : { scale };
}

function tableMarks(look: TableLook, table: Node, at: number, holders: readonly Node[], out: Mark[]): void {
	const inFloat = holders[0]?.type.name === 'table_wrapper';
	out.push({
		from: at,
		to: at + table.nodeSize,
		cls: look.fillsWidth(table) ? 'rules-as-printed' : 'rules-as-printed table-natural-width',
		spec: {
			fillsWidth: look.fillsWidth(table),
			side: inFloat ? 'center' : (look.sideIn(holders) ?? 'left'),
			...withScale(look.scaleIn?.(holders) ?? null)
		}
	});
	const padX = look.cellPadIn?.(holders) ?? undefined;
	for (const [cell, own] of look.edgesOf(table, inFloat)) {
		const edges = padX ? { ...own, padX } : own;
		const names = [
			edges.top && `rule-top-${edges.top}`,
			edges.bottom && `rule-bottom-${edges.bottom}`,
			edges.left && 'rule-left',
			edges.right && 'rule-right',
			edges.align && `cell-${edges.align}`
		].filter(Boolean);
		const from = at + 1 + cell;
		if (names.length || padX) out.push({ from, to: from + table.nodeAt(cell)!.nodeSize, cls: names.join(' '), spec: ruleSpecOf(edges) });
	}
}

export function tableRulesPlugin(look: TableLook): Plugin<DecorationSet> {
	// what a top-level block holds, kept while it is the same node: an edit reads one block again
	const inBlock = new WeakMap<Node, Mark[]>();

	function marksIn(block: Node): Mark[] {
		let marks = inBlock.get(block);
		if (marks) return marks;
		marks = [];
		const found = marks;
		if (block.type.name === 'table') tableMarks(look, block, 0, [], found);
		else
			block.descendants((node, pos) => {
				if (node.type.name !== 'table') return !node.isTextblock;
				const $pos = block.resolve(pos);
				const holders = Array.from({ length: $pos.depth + 1 }, (_, i) => $pos.node($pos.depth - i));
				tableMarks(look, node, pos + 1, holders, found);
				return false;
			});
		inBlock.set(block, marks);
		return marks;
	}

	function decorate(doc: Node): DecorationSet {
		const decorations: Decoration[] = [];
		doc.forEach((block, offset) => {
			for (const mark of marksIn(block))
				decorations.push(Decoration.node(offset + mark.from, offset + mark.to, { class: mark.cls }, mark.spec));
		});
		return decorations.length ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
	}

	const plugin: Plugin<DecorationSet> = new Plugin<DecorationSet>({
		key: tableRulesKey,
		look,
		state: {
			init: (_config, state) => decorate(state.doc),
			apply(tr, old) {
				if (!tr.docChanged) return old;
				return typedInParagraph(tr) ? old.map(tr.mapping, tr.doc) : decorate(tr.doc);
			}
		},
		props: { decorations: (state) => plugin.getState(state) }
	});
	return plugin;
}

function tableAround(state: EditorState): { from: number; to: number; node: Node } | null {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth--) {
		const node = $from.node(depth);
		if (node.type.name === 'table') return { from: $from.before(depth), to: $from.after(depth), node };
	}
	return null;
}

/** the table holding the caret shows the edges that print no rule, as it does under the pointer; its cells carry it for the canvas */
export function tableCaretPlugin(): Plugin {
	let last: { doc: Node; from: number; set: DecorationSet } | null = null;
	return new Plugin({
		props: {
			decorations(state) {
				const table = tableAround(state);
				if (!table) return null;
				if (last?.doc === state.doc && last.from === table.from) return last.set;
				const spec = { caretGuide: true };
				const marks = [Decoration.node(table.from, table.to, { class: 'table-has-caret' }, spec)];
				table.node.forEach((row, rowAt) =>
					row.forEach((cell, cellAt) => {
						const from = table.from + 2 + rowAt + cellAt;
						marks.push(Decoration.node(from, from + cell.nodeSize, {}, spec));
					})
				);
				last = { doc: state.doc, from: table.from, set: DecorationSet.create(state.doc, marks) };
				return last.set;
			}
		}
	});
}
