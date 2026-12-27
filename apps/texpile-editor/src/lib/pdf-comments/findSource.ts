// From a place on the PDF to the stretch of source a comment on it stands on
import { buildAnchor, type CommentAnchor } from '$lib/comments/anchor';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import { blankComments } from '$lib/languages/latex/texCode';
import type { PageBox, SourcePlace } from '$lib/workspace/syncTexPlaces';
import type { Range } from './match/places';
import { objectBox } from './objectBox';
import { pageItems, type PageItem } from './page/pageText';
import type { PdfCommentsHost, SourceText } from './pdfCommentsHost.svelte';
import { callReading, isDrawingFile } from './source/drawingInput';
import type { PdfSpot } from './source/pickInSource';
import { askMatcher } from './worker/pdfMatchClient';

/** in points from the top left of a page, counted from 0 */
export type PagePoint = { page: number; x: number; y: number };

export type PdfTarget = {
	/** the selected words, or the piece of text under the pointer */
	words: { from: PdfSpot; to: PdfSpot } | null;
	point: PagePoint | null;
	/** the whole paragraph, formula, table or picture there */
	whole: boolean;
};

export type FoundSource = { file: string; text: string; range: Range; anchor: CommentAnchor };
/** changed: the file was edited after this PDF was made. unknown: SyncTeX names no file of the folder */
export type SourceMiss = 'changed' | 'unknown';

const MOST_PICTURES = 40;

/** what prints a file LaTeX writes itself */
const PRINTED_BY: Record<string, RegExp> = {
	bbl: /\\(?:bibliography|printbibliography)(?![A-Za-z])/,
	toc: /\\tableofcontents(?![A-Za-z])/,
	lof: /\\listoffigures(?![A-Za-z])/,
	lot: /\\listoftables(?![A-Za-z])/,
	ind: /\\printindex(?![A-Za-z])/
};

function pointOf(item: PageItem, char: number, origin: { x: number; top: number }): { x: number; y: number } {
	const along = item.str.length ? (item.width * (char + 0.5)) / item.str.length : 0;
	return {
		x: item.x + along * Math.cos(item.angle) - origin.x,
		y: origin.top - item.y - along * Math.sin(item.angle) - item.height * 0.25
	};
}

function contains(box: PageBox, point: PagePoint): boolean {
	return (
		box.page === point.page + 1 &&
		point.x >= box.left &&
		point.x <= box.left + box.width &&
		point.y >= box.top &&
		point.y <= box.top + box.height
	);
}

/** the call that prints a written file, in the document's own sources */
async function printer(host: PdfCommentsHost, file: string): Promise<FoundSource | null> {
	const command = PRINTED_BY[file.slice(file.lastIndexOf('.') + 1).toLowerCase()];
	if (!command) return null;
	for (const { file: source, text } of await host.sources()) {
		const at = command.exec(blankComments(text));
		if (!at) continue;
		const group = /^(?:\s*\[[^\]]*\])?(?:\{[^}]*\})?/.exec(text.slice(at.index + at[0].length))![0];
		return found(source, text, { from: at.index, to: at.index + at[0].length + group.length });
	}
	return null;
}

async function drawingCall(host: PdfCommentsHost, file: string): Promise<FoundSource | null> {
	for (const { file: source, text } of await host.sources()) {
		const range = callReading(text, file);
		if (range) return found(source, text, range);
	}
	return null;
}

async function objectAt(
	host: PdfCommentsHost,
	viewer: PDFViewerCore,
	point: PagePoint,
	sources: SourceText[]
): Promise<FoundSource | null> {
	let looked = 0;
	for (const { file, text } of sources) {
		for (const object of await askMatcher('objects', { text })) {
			if (++looked > MOST_PICTURES) return null;
			const box = await objectBox(host, viewer, file, text, object);
			if (box && contains(box, point)) return found(file, text, object.range);
		}
	}
	return null;
}

/** SyncTeX has a scaled picture at the size of its file, which can cover the one beside it */
async function besides(host: PdfCommentsHost, viewer: PDFViewerCore, point: PagePoint, source: FoundSource): Promise<FoundSource> {
	const { file, text, range } = source;
	const objects = await askMatcher('objects', { text });
	const at = objects.findIndex((o) => o.range.from === range.from && o.range.to === range.to);
	const turn = objects[at]?.picture;
	if (!turn || turn.of < 2) return source;
	for (const object of [objects[at], ...objects.slice(at - turn.nth, at - turn.nth + turn.of)]) {
		const box = await objectBox(host, viewer, file, text, object);
		if (box && contains(box, point)) return found(file, text, object.range);
	}
	return source;
}

function found(file: string, text: string, range: Range): FoundSource {
	return { file, text, range, anchor: buildAnchor(text, range.from, range.to) };
}

export async function findSource(host: PdfCommentsHost, viewer: PDFViewerCore, target: PdfTarget): Promise<FoundSource | SourceMiss> {
	const pdf = viewer.document;
	const { words } = target;
	const page = words?.from.page ?? target.point?.page;
	if (!pdf || page === undefined) return 'unknown';
	const firstPage = Math.max(0, page - 1);
	const lastPage = Math.min(pdf.numPages - 1, (words?.to.page ?? page) + 1);
	const pages = await Promise.all(Array.from({ length: lastPage - firstPage + 1 }, (_, i) => pageItems(pdf, firstPage + i)));
	const origin = viewer.getPageView(page)!.pdfOrigin;
	const point = target.point ?? { page, ...pointOf(pages[page - firstPage][words!.from.piece], words!.from.char, origin) };
	const place: SourcePlace | null = await host.sourceOf(page + 1, point.x, point.y);
	if (!place) return (target.whole ? await objectAt(host, viewer, point, await host.sources()) : null) ?? 'unknown';
	const drawing = isDrawingFile(place.file) ? await drawingCall(host, place.file) : null;
	if (drawing) return drawing;
	const text = await host.readText(place.file);
	const printed = PRINTED_BY[place.file.slice(place.file.lastIndexOf('.') + 1).toLowerCase()] ? await printer(host, place.file) : null;
	if (printed) return printed;
	if (text === null) return 'unknown';
	const changed = await host.changedSincePdf(place.file);
	const range = await askMatcher('pick', {
		text,
		pages: pages.map((items) => items.map(({ str, y }) => ({ str, y }))),
		firstPage,
		words,
		line: changed ? null : place.line,
		whole: target.whole
	});
	if (range) return besides(host, viewer, point, found(place.file, text, range));
	return changed ? 'changed' : 'unknown';
}
