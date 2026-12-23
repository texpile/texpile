// One shape over the selected lines, as an SVG path: overlapping parts of a path are filled once
import type { Box } from './lineBoxes';

/** lines this close, in line heights, are joined */
const LINE_GAP = 0.75;

function rect([x0, y0, x1, y1]: Box): string {
	return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
}

/** what lies between two lines, only where both are selected */
function between(a: Box, b: Box): Box | null {
	const [above, below] = a[1] <= b[1] ? [a, b] : [b, a];
	const gap = below[1] - above[3];
	const left = Math.max(a[0], b[0]);
	const right = Math.min(a[2], b[2]);
	if (gap <= 0 || right <= left || gap > LINE_GAP * Math.min(a[3] - a[1], b[3] - b[1])) return null;
	return [left, above[3], right, below[1]];
}

/** `lines` in reading order, y down */
export function selectionPath(lines: Box[]): string {
	return lines
		.flatMap((line, i) => {
			const joint = i ? between(lines[i - 1], line) : null;
			return joint ? [line, joint] : [line];
		})
		.map(rect)
		.join('');
}
