// `synctex view` lists the records of a line in no useful order, so the first one is often another line of the
// paragraph, and the line a page broke at also carries the boxes the output routine built for that page
export type SyncRecord = { page: number; x: number; y: number; h: number; v: number; W: number; H: number };

export type SyncTarget = { page: number; h: number; v: number; W: number; H: number };

export function parseRecords(out: string): SyncRecord[] {
	const records: SyncRecord[] = [];
	let cur: Partial<SyncRecord> | null = null;
	for (const line of out.split(/\r?\n/)) {
		const m = line.match(/^(Page|x|y|h|v|W|H):(.+)$/);
		if (!m) continue;
		if (m[1] === 'Page') {
			cur = { page: Number(m[2]) };
			records.push(cur as SyncRecord);
		} else if (cur) cur[m[1] as Exclude<keyof SyncRecord, 'page'>] = Number(m[2]);
	}
	return records.filter((r) => [r.page, r.x, r.y, r.h, r.v, r.W, r.H].every(Number.isFinite));
}

/** drops every page the line shipped out: its page box, header, footer and floats sit there, marked by an empty
 *  box at the page origin, and the line's own text starts on the next page */
export function dropShippedPages(records: SyncRecord[]): SyncRecord[] {
	const shipped = new Set(records.filter((r) => (r.x === 0 && r.y === 0) || (r.W === 0 && r.H === 0)).map((r) => r.page));
	return records.filter((r) => !shipped.has(r.page));
}

function overlaps(a: SyncRecord, b: SyncRecord): boolean {
	return a.page === b.page && a.h < b.h + Math.max(b.W, 1) && b.h < a.h + Math.max(a.W, 1);
}

/** the line's records grouped by page and column, in reading order */
function columnsOf(records: SyncRecord[]): SyncRecord[][] {
	const columns: SyncRecord[][] = [];
	for (const r of records) {
		const column = columns.find((c) => c.some((o) => overlaps(o, r)));
		if (column) column.push(r);
		else columns.push([r]);
	}
	return columns.sort((a, b) => a[0].page - b[0].page || leftOf(a) - leftOf(b));
}

function leftOf(column: SyncRecord[]): number {
	return Math.min(...column.map((r) => r.h));
}

/** the box to highlight: the part of the line in the column the caret's share of the line falls in */
export function pickForwardTarget(records: SyncRecord[], fraction: number): SyncTarget | null {
	if (!records.length) return null;
	const columns = columnsOf(records);
	let at = Math.min(records.length - 1, Math.floor(Math.max(0, fraction) * records.length));
	const column = columns.find((c) => (at -= c.length) < 0) ?? columns[columns.length - 1];
	const left = leftOf(column);
	const right = Math.max(...column.map((r) => r.h + r.W));
	const top = Math.min(...column.map((r) => r.v - r.H));
	const bottom = Math.max(...column.map((r) => r.v));
	return { page: column[0].page, h: left, v: bottom, W: right - left, H: bottom - top };
}
