import type { Node } from 'prosemirror-model';
import type {
	ConversionContext,
	Ctx,
	ImportCall,
	LatexDocumentPlugin,
	LatexSaveCore,
	PmNode,
	TreeEnvironment,
	TreeImport
} from '$lib/languages/latex/visual/core/document';
import { tableBlocks, tableWrapperBlocks } from './import/tableTree';
import { boxedTabularOfCall, boxedTabularOfEnvironment, TABLE_BOXES, type BoxedTabular } from './import/tableBoxes';
import { isTableRuleWithoutArguments } from './import/tableRules';
import { serializeCell, serializeRowCells, serializeTable } from './save/tableSerializer';
import { tableFrameHolds } from './save/tableFrame';

function grid(im: TreeImport, env: TreeEnvironment): PmNode[] {
	return tableBlocks(im, env);
}

function boxedTable(im: TreeImport, boxed: BoxedTabular | null): PmNode[] | null {
	const made = boxed ? tableBlocks(im, im.core.environment(boxed.tabular.piece.node)) : [];
	if (made.length !== 1 || made[0].type.name !== 'table') return null;
	return [made[0].type.create({ ...made[0].attrs, boxBefore: boxed!.before, boxAfter: boxed!.after }, made[0].content)];
}

// any other use stays the chip the box draws its content in
function boxedTableCall(im: TreeImport, call: ImportCall, ctx: ConversionContext): PmNode[] {
	return boxedTable(im, boxedTabularOfCall(im, call)) ?? [im.core.chip(call, ctx)];
}

function whole(node: Node, _ctx: Ctx, core: LatexSaveCore): string {
	return serializeTable(node, core.node);
}

export const tableDocument: LatexDocumentPlugin = {
	import: {
		environments: {
			table: tableWrapperBlocks,
			'table*': tableWrapperBlocks,
			tabular: grid,
			'tabular*': grid,
			tabularx: grid,
			longtable: grid,
			adjustbox: (im, env) => boxedTable(im, boxedTabularOfEnvironment(im, env))
		},
		commands: Object.fromEntries([...TABLE_BOXES].map((name) => [name, boxedTableCall])),
		blocks: (_name, im, call) => boxedTabularOfCall(im, call) !== null,
		reads: isTableRuleWithoutArguments
	},
	save: {
		endsParagraph: ['table_wrapper'],
		frameHolds: tableFrameHolds,
		nodes: {
			table_wrapper: whole,
			table: whole,
			table_caption: whole,
			table_notes: whole,
			table_row: (node, ctx, core) => serializeRowCells(node, ctx.parent?.type.name === 'table' ? ctx.parent : null, core.node),
			table_cell: (node, ctx, core) => serializeCell(node, ctx.index === 0, core.node),
			table_header: whole
		}
	}
};
