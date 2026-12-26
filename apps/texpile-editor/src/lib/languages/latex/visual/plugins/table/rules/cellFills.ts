// the fill a cell prints from xcolor's table commands: a \rowcolor before its row's first cell, a \cellcolor in the cell,
// a \columncolor in the column spec
import type { Node } from 'prosemirror-model';
import { cssColor, cssModelColor } from '$lib/languages/latex/visual/core';

type FillCommands = { rowcolor?: string; cellcolor?: string; columncolor?: string };

const FILL = /\\(rowcolor|cellcolor|columncolor)\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g;

function commandsIn(source: string): FillCommands {
	const found: FillCommands = {};
	for (const [, name, model, value] of source.matchAll(FILL)) {
		const css = model === undefined ? cssColor(value) : cssModelColor(model, value);
		if (css) found[name as keyof FillCommands] = css;
	}
	return found;
}

/** the fill of a column from what `>{...}` puts before its cells */
export function columnFill(before: string): string | undefined {
	return commandsIn(before).columncolor;
}

function chipCommands(cell: Node): FillCommands {
	const chips: string[] = [];
	cell.descendants((node) => {
		if (node.type.name === 'inline_latex' || node.type.name === 'raw_latex') chips.push(node.textContent);
		return true;
	});
	return commandsIn(chips.join('\n'));
}

/** the fill of each cell its row or its own command colors, by the cell's offset inside the table */
export function cellFillsOf(table: Node): Map<number, string> {
	const fills = new Map<number, string>();
	let rowEnd = '';
	table.forEach((row, rowOffset) => {
		let rowFill = commandsIn(`${rowEnd}\n${String(row.attrs.topRules ?? '')}`).rowcolor;
		rowEnd = String(row.attrs.rowEnd ?? '');
		row.forEach((cell, cellOffset, index) => {
			const own = chipCommands(cell);
			if (index === 0 && own.rowcolor) rowFill = own.rowcolor;
			const fill = own.cellcolor ?? rowFill;
			if (fill) fills.set(rowOffset + 1 + cellOffset, fill);
		});
	});
	return fills;
}
