// Boxes of the pieces of a line, joined into one box for the line

/** two corners, the smaller x and y first; y runs either way */
export type Box = [x0: number, y0: number, x1: number, y1: number];

/** two pieces of one line this close, in line heights, share a box */
const JOINED = 1.2;

function sameLine(a: Box, b: Box): boolean {
	const height = Math.max(a[3] - a[1], b[3] - b[1]);
	const overlap = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
	return overlap > 0.3 * Math.min(a[3] - a[1], b[3] - b[1]) && b[0] - a[2] < JOINED * height && b[0] > a[0] - height;
}

/** `boxes` in reading order */
export function lineBoxes(boxes: Box[]): Box[] {
	const lines: Box[] = [];
	for (const box of boxes) {
		const last = lines[lines.length - 1];
		if (last && sameLine(last, box)) {
			last[0] = Math.min(last[0], box[0]);
			last[1] = Math.min(last[1], box[1]);
			last[2] = Math.max(last[2], box[2]);
			last[3] = Math.max(last[3], box[3]);
		} else lines.push([...box]);
	}
	return lines;
}
