// a range over several lines and blocks shades as one band, as Google Docs draws it: each row grows down to the row under it
import type { DocRect } from '../contracts/layoutTypes';
import type { SelectionShade } from './paintSelection';

type Row = { top: number; bottom: number; rects: { list: DocRect[]; index: number }[] };

function rowsOf(shade: { under: DocRect[]; over: DocRect[] }): Row[] {
	const all = [shade.under, shade.over].flatMap((list) => list.map((rect, index) => ({ list, index, rect })));
	all.sort((a, b) => a.rect.y - b.rect.y);
	const rows: Row[] = [];
	for (const { list, index, rect } of all) {
		const row = rows.at(-1);
		if (row && rect.y < row.bottom - 0.5) {
			row.bottom = Math.max(row.bottom, rect.y + rect.height);
			row.rects.push({ list, index });
		} else rows.push({ top: rect.y, bottom: rect.y + rect.height, rects: [{ list, index }] });
	}
	return rows;
}

function grow(row: Row, edge: 'top' | 'bottom', to: number): void {
	for (const { list, index } of row.rects) {
		const rect = list[index];
		if (edge === 'bottom' && rect.y + rect.height >= row.bottom - 1) list[index] = { ...rect, height: to - rect.y };
		if (edge === 'top' && rect.y <= row.top + 1) list[index] = { ...rect, y: to, height: rect.y + rect.height - to };
	}
}

/** `reach`: where the first row goes up to and the last row down to when the range runs on into the block there */
export function joinedShade(shade: SelectionShade, reach: { top: number | null; bottom: number | null }): SelectionShade {
	const joined = { under: [...shade.under], over: [...shade.over] };
	const rows = rowsOf(joined);
	if (!rows.length) return shade;
	rows.forEach((row, i) => {
		const below = rows[i + 1]?.top ?? reach.bottom;
		if (below !== null && below > row.bottom) grow(row, 'bottom', below);
	});
	if (reach.top !== null && reach.top < rows[0].top) grow(rows[0], 'top', reach.top);
	return joined;
}
