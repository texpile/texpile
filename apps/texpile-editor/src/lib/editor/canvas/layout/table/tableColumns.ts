// column widths (CSS 2.1 17.5.2): auto layout between the columns' min-content and max-content widths, fixed layout
// from the widths the columns state

/** a column's min-content and max-content widths and the width it states, borders and padding of its cells included */
// floor: the min its content needs, below a stated min-width
export type ColumnWidths = { min: number; max: number; fixed: number | null; floor: number };

function sum(values: readonly number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

/** shares `amount` out in proportion to the weights, equally when they are all zero */
export function shareOut(amount: number, weights: readonly number[]): number[] {
	const total = sum(weights);
	return weights.map((weight) => (total > 0 ? (amount * weight) / total : amount / Math.max(1, weights.length)));
}

/** every column held to one cap, the one that makes them fill `grid` */
function capWidest(grid: number, widths: readonly number[]): number[] {
	const sorted = [...widths].sort((a, b) => a - b);
	let below = 0;
	for (const [i, width] of sorted.entries()) {
		const cap = (grid - below) / (sorted.length - i);
		if (cap <= width) return widths.map((each) => Math.min(each, cap));
		below += width;
	}
	return [...widths];
}

/** the fr columns share what the others' content leaves by their weights, none below its own min (in `widths`) */
function frColumnWidths(widths: readonly number[], grows: readonly number[], grid: number): number[] {
	const out = [...widths];
	const sharing = new Set(grows.flatMap((grow, i) => (grow > 0 ? [i] : [])));
	for (;;) {
		const free = grid - sum(out.filter((_, i) => !sharing.has(i)));
		const weight = sum([...sharing].map((i) => grows[i]));
		const short = [...sharing].filter((i) => (free * grows[i]) / weight < widths[i]);
		if (!short.length) {
			for (const i of sharing) out[i] = (free * grows[i]) / weight;
			return out;
		}
		for (const i of short) sharing.delete(i);
	}
}

/** auto layout: every column at its min below the min widths, between min and max in proportion, past the max widths the
 * columns that state no width grow in proportion to their max widths. `grows`: a Typst fr share per column, which takes
 * the room past the others' content in its place */
export function autoColumnWidths(columns: readonly ColumnWidths[], grid: number, grows: readonly number[] = []): number[] {
	const mins = columns.map((column) => column.min);
	const maxes = columns.map((column, i) => (grows[i] ? column.min : Math.max(column.min, column.max)));
	const minSum = sum(mins);
	const maxSum = sum(maxes);
	if (grid <= minSum) {
		// an editor table never runs past its column: stated min widths give way before content does
		const floors = columns.map((column) => Math.min(column.floor, column.min));
		const floorSum = sum(floors);
		// then the widest columns give way first, so a narrow label column keeps its words whole
		if (grid <= floorSum) return capWidest(grid, floors);
		const give = shareOut(
			grid - floorSum,
			mins.map((min, i) => min - floors[i])
		);
		return floors.map((floor, i) => floor + give[i]);
	}
	if (grid <= maxSum) {
		const share = (grid - minSum) / (maxSum - minSum);
		return columns.map((_, i) => mins[i] + (maxes[i] - mins[i]) * share);
	}
	if (grows.some((grow) => grow > 0)) return frColumnWidths(maxes, grows, grid);
	const growing = columns.map((column) => (columns.some((each) => each.fixed === null) ? column.fixed === null : true));
	const weights = maxes.map((max, i) => (growing[i] ? max : 0));
	const extra = shareOut(grid - maxSum, sum(weights) > 0 ? weights : growing.map(Number));
	return maxes.map((max, i) => max + extra[i]);
}

/** fixed layout: stated widths as they are, the rest of the grid shared equally by the others; with every column
 * stated, the grid's extra width goes to them in proportion */
export function fixedColumnWidths(stated: readonly (number | null)[], grid: number): number[] {
	const known = sum(stated.map((width) => width ?? 0));
	const open = stated.filter((width) => width === null).length;
	if (open) {
		const each = Math.max(0, (grid - known) / open);
		return stated.map((width) => width ?? each);
	}
	if (grid <= known || known === 0) return stated.map((width) => width!);
	const extra = shareOut(grid - known, stated as number[]);
	return stated.map((width, i) => width! + extra[i]);
}
