// reads the .synctex the browser's LaTeX writes; the desktop asks the synctex program instead
import { dropShippedPages, pickForwardTarget, type SyncRecord } from '../../../../../electron/src/fs/synctex/forwardRecords';

/** `stacks`: it holds columns of its own, such as the two of a page or the panels of a figure */
type SyncBox = {
	page: number;
	line: number;
	h: number;
	v: number;
	W: number;
	H: number;
	D: number;
	horizontal: boolean;
	parent: SyncBox | null;
	stacks: boolean;
	/** a mark of the text itself has come */
	begun: boolean;
};
/** `row` is null for the page's own box, whose line is the one that shipped the page */
type SyncMark = { tag: number; line: number; h: number; v: number; page: number; row: SyncBox | null; margin: boolean };

const SP_PER_POINT = 65781.76;
// how far a click between two rows of text may be from them and still mean them, and not the columns around them
const ROW_REACH = 20;

function headerPoints(text: string, name: string): number {
	return Number(new RegExp(`^${name}:(-?\\d+)$`, 'm').exec(text)?.[1] ?? 0) / SP_PER_POINT;
}

/** the row of text a mark sits in: a horizontal box stacked in a column. The space between rows has none */
function rowOf(box: SyncBox): SyncBox | null {
	let at = box;
	while (at.horizontal && at.parent?.horizontal) at = at.parent;
	return at.horizontal && at.W > 0 && at.H + at.D > 0 ? at : null;
}

function distanceTo(box: SyncBox, x: number, y: number): number {
	const dx = Math.max(box.h - x, 0, x - (box.h + box.W));
	const dy = Math.max(box.v - box.H - y, 0, y - (box.v + box.D));
	return Math.hypot(dx, dy);
}

/** as `synctex view` prints it: the page's own box is at 0,0 and has no size */
function recordOf({ page, row, h, v }: SyncMark): SyncRecord {
	return row ? { page, x: h, y: v, h: row.h, v: row.v + row.D, W: row.W, H: row.H + row.D } : { page, x: 0, y: 0, h: 0, v: 0, W: 0, H: 0 };
}

export class SyncTexData {
	private readonly tags = new Map<string, number>();
	private readonly files = new Map<number, string>();
	private readonly marks: SyncMark[] = [];

	/** `root` is the folder TeX ran in; files outside it are packages, which no one jumps to */
	constructor(text: string, root: string) {
		let page = 0;
		let open = null as SyncBox | null;
		// XeTeX's points start an inch in from the page's corner, and its header says so
		const offsetX = headerPoints(text, 'X Offset');
		const offsetY = headerPoints(text, 'Y Offset');
		for (const entry of text.split('\n')) {
			const input = /^Input:(\d+):(.*)$/.exec(entry);
			if (input?.[2].startsWith(`${root}/`)) {
				const file = input[2].slice(root.length + 1).replace(/^(\.\/)+/, '');
				this.tags.set(file, Number(input[1]));
				this.files.set(Number(input[1]), file);
			}
			if (entry[0] === '{') page = Number(entry.slice(1));
			else if (entry[0] === ']' || entry[0] === ')') open = open?.parent ?? null;
			const mark = /^([[(vhxkgr$])(\d+),(\d+)(?:,-?\d+)?:(-?\d+),(-?\d+)(?::(-?\d+)(?:,(-?\d+),(-?\d+))?)?/.exec(entry);
			if (!mark) continue;
			const [tag, line, x, y, W, H, D] = mark.slice(2).map((part, i) => (i < 2 ? Number(part) : Number(part ?? 0) / SP_PER_POINT));
			const h = x + offsetX;
			const v = y + offsetY;
			const opens = entry[0] === '[' || entry[0] === '(';
			const around = open && rowOf(open);
			if (around && entry[0] === '[' && H + D > 0) around.stacks = true;
			const outermost = !open;
			if (opens) open = { page, line, h, v, W, H, D, horizontal: entry[0] === '(', parent: open, stacks: false, begun: false };
			const row = opens ? null : around;
			// a row's first marks and the space at its right edge carry the line the paragraph ended at, not the text's
			if (row && line < row.line) row.begun = true;
			const margin = !!row && (line > row.line || (line === row.line && (!row.begun || h > row.h + row.W - 1)));
			if (this.files.has(tag) && (row || outermost)) this.marks.push({ tag, line, h, v, page, row, margin });
		}
	}

	/** where a source line prints, else the nearest line that does: the next one, as for a \label, then the one before.
	 *  `y` is the box's bottom, in points from the page's top left */
	forward(file: string, line: number): { page: number; x: number; y: number; w: number; h: number } | null {
		const tag = this.tags.get(file);
		const marks = this.marks.filter((mark) => mark.tag === tag);
		const lines = [...new Set(marks.map((mark) => mark.line))].sort((a, b) => a - b);
		for (const at of [...lines.filter((l) => l >= line), ...lines.filter((l) => l < line).reverse()]) {
			const records = marks.filter((mark) => mark.line === at).map(recordOf);
			const target = pickForwardTarget(dropShippedPages(records), 0);
			if (target) return { page: target.page, x: target.h, y: target.v, w: target.W, h: target.H };
		}
		return null;
	}

	/** the source line behind a point of a page */
	inverse(page: number, x: number, y: number): { file: string; line: number } | null {
		let best: SyncMark | null = null;
		let bestRank = [Infinity, Infinity, Infinity];
		for (const mark of this.marks) {
			if (mark.page !== page || !mark.row) continue;
			const rank = [
				distanceTo(mark.row, x, y) + (mark.row.stacks ? ROW_REACH : 0),
				mark.row.W * (mark.row.H + mark.row.D),
				Math.abs(mark.h - x) + (mark.margin ? mark.row.W : 0)
			];
			const differs = rank.findIndex((part, i) => part !== bestRank[i]);
			if (differs >= 0 && rank[differs] < bestRank[differs]) [best, bestRank] = [mark, rank];
		}
		return best && { file: this.files.get(best.tag)!, line: best.line };
	}
}
