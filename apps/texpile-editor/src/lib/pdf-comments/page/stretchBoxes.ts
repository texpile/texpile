// The boxes a stretch of a page's text covers, in the PDF's own coordinates
import type { PageStretch } from '../source/placeOnPages';
import { characterStops, type GlyphWidths } from './glyphWidths';
import type { PageItem } from './pageText';

/** corners, x to the right and y up */
export type PdfBox = [x0: number, y0: number, x1: number, y1: number];

const ABOVE = 0.78;
const BELOW = 0.24;
/** two pieces of one line this close, in line heights, share a box */
const JOINED = 1.2;

function boxOfPiece(item: PageItem, from: number, to: number, widths: GlyphWidths): PdfBox | null {
	const stops = characterStops(item.str, item.height, item.width, widths.get(item.font));
	const start = (stops[Math.min(from, item.str.length)] ?? 0) * item.width;
	const end = (stops[Math.min(to, item.str.length)] ?? 1) * item.width;
	if (end - start < 0.1 || !item.height) return null;
	const cos = Math.cos(item.angle);
	const sin = Math.sin(item.angle);
	function corner(along: number, up: number): [number, number] {
		return [item.x + along * cos - up * sin, item.y + along * sin + up * cos];
	}
	const [ax, ay] = corner(start, -BELOW * item.height);
	const [bx, by] = corner(end, ABOVE * item.height);
	return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
}

function sameLine(a: PdfBox, b: PdfBox): boolean {
	const height = Math.max(a[3] - a[1], b[3] - b[1]);
	const overlap = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
	return overlap > 0.3 * Math.min(a[3] - a[1], b[3] - b[1]) && b[0] - a[2] < JOINED * height && b[0] > a[0] - height;
}

export function stretchBoxes(items: PageItem[], stretch: PageStretch, widths: GlyphWidths): PdfBox[] {
	const lines: PdfBox[] = [];
	for (let piece = stretch.from.piece; piece <= stretch.to.piece; piece++) {
		const item = items[piece];
		if (!item?.str.trim()) continue;
		const from = piece === stretch.from.piece ? stretch.from.char : 0;
		const to = piece === stretch.to.piece ? stretch.to.char : item.str.trimEnd().length;
		const box = boxOfPiece(item, from, to, widths);
		if (!box) continue;
		const last = lines[lines.length - 1];
		if (last && sameLine(last, box)) {
			last[0] = Math.min(last[0], box[0]);
			last[1] = Math.min(last[1], box[1]);
			last[2] = Math.max(last[2], box[2]);
			last[3] = Math.max(last[3], box[3]);
		} else lines.push(box);
	}
	return lines;
}
