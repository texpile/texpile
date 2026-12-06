// the fill a cell prints from xcolor's table commands: a \rowcolor before its row's first cell, a \cellcolor in the cell
import type { Node } from 'prosemirror-model';
import { cssColor, cssModelColor } from '$lib/languages/latex/visual/core';

type FillCommands = { rowcolor?: string; cellcolor?: string };

const FILL = /\\(rowcolor|cellcolor)\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g;

function commandsIn(source: string): FillCommands {
	const found: FillCommands = {};
	for (const [, name, model, value] of source.matchAll(FILL)) {
		const css = model === undefined ? cssColor(value) : cssModelColor(model, value);
		if (css) found[name as keyof FillCommands] = css;
	}
	return found;
}

function chipCommands(cell: Node): FillCommands {
	const chips: string[] = [];
	cell.descendants((node) => {
		if (node.type.name === 'inline_latex' || node.type.name === 'raw_latex') chips.push(node.textContent);
		return true;
	});
	return commandsIn(chips.join('\n'));
}

/** each cell's fill by its offset inside the table */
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
