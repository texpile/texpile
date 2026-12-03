export type RowColumn = { row: number; column: number };

/** Overleaf counts rows as lines split at "\n" and columns in UTF-16 units; a position past the end lands on the end */
export function offsetOfRowColumn(text: string, row: number, column: number): number {
	let start = 0;
	for (let line = 0; line < row; line++) {
		const next = text.indexOf('\n', start);
		if (next < 0) return text.length;
		start = next + 1;
	}
	const end = text.indexOf('\n', start);
	const lineEnd = end < 0 ? text.length : end;
	return Math.min(start + Math.max(0, column), lineEnd);
}

export function rowColumnOfOffset(text: string, offset: number): RowColumn {
	const at = Math.min(Math.max(0, offset), text.length);
	let row = 0;
	let start = 0;
	for (let next = text.indexOf('\n'); next >= 0 && next < at; next = text.indexOf('\n', start)) {
		row++;
		start = next + 1;
	}
	return { row, column: at - start };
}
