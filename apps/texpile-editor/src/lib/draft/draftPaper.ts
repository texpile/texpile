import type { DraftPage } from '$lib/workspace/fileSystem';

// The page geometry a compile reports.
export type PaperMetrics = {
	// TeX's 1in reference point, moved by the document's \hoffset/\voffset
	mx: number;
	my: number;
	// files whose paragraphs the engine stamped, in id order; a line record's `sf` indexes this 1-based
	srcFiles: string[];
};

type PageSize = Pick<DraftPage, 'w' | 'h' | 'rotate'>;
type Point = { x: number; y: number };

// a4, until the first compile says
const NO_PAGE: PageSize = { w: 597.5, h: 845, rotate: 0 };

export function sizeOf(page: PageSize | undefined): PageSize {
	return page ?? NO_PAGE;
}

/** a page's size as the reader sees it, turned */
export function shownSize(p: PageSize): { w: number; h: number } {
	return p.rotate % 180 ? { w: p.h, h: p.w } : { w: p.w, h: p.h };
}

/** the turn as a canvas transform, from the page as TeX set it to the page as shown (pt, from the top left) */
export function turnOf(p: PageSize): [a: number, b: number, c: number, d: number, e: number, f: number] {
	if (p.rotate === 90) return [0, 1, -1, 0, p.h, 0];
	if (p.rotate === 180) return [-1, 0, 0, -1, p.w, p.h];
	if (p.rotate === 270) return [0, -1, 1, 0, 0, p.w];
	return [1, 0, 0, 1, 0, 0];
}

export function toShown(p: PageSize, { x, y }: Point): Point {
	const [a, b, c, d, e, f] = turnOf(p);
	return { x: a * x + c * y + e, y: b * x + d * y + f };
}

export function fromShown(p: PageSize, { x, y }: Point): Point {
	const [a, b, c, d, e, f] = turnOf(p);
	// a quarter turn's inverse is its transpose
	return { x: a * (x - e) + b * (y - f), y: c * (x - e) + d * (y - f) };
}

/** a box in record space, where it shows on the page */
export function boxShown(p: PageSize, paper: PaperMetrics, box: { colL: number; colR: number; top: number; bottom: number }) {
	const from = toShown(p, { x: paper.mx + box.colL, y: paper.my + box.top });
	const to = toShown(p, { x: paper.mx + box.colR, y: paper.my + box.bottom });
	return { left: Math.min(from.x, to.x), top: Math.min(from.y, to.y), w: Math.abs(to.x - from.x), h: Math.abs(to.y - from.y) };
}
