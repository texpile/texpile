// The boxes a stretch of a page's text covers, in the PDF's own coordinates
import { lineBoxes, type Box } from '$lib/pdf-view/selection/lineBoxes';
import type { PageStretch } from '../source/placeOnPages';
import { characterStops, type GlyphWidths } from './glyphWidths';
import type { PageItem } from './pageText';

/** corners, x to the right and y up */
export type PdfBox = Box;

const ABOVE = 0.78;
const BELOW = 0.24;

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

export function stretchBoxes(items: PageItem[], stretch: PageStretch, widths: GlyphWidths): PdfBox[] {
	const boxes: PdfBox[] = [];
	for (let piece = stretch.from.piece; piece <= stretch.to.piece; piece++) {
		const item = items[piece];
		if (!item?.str.trim()) continue;
		const from = piece === stretch.from.piece ? stretch.from.char : 0;
		const to = piece === stretch.to.piece ? stretch.to.char : item.str.trimEnd().length;
		const box = boxOfPiece(item, from, to, widths);
		if (box) boxes.push(box);
	}
	return lineBoxes(boxes);
}
