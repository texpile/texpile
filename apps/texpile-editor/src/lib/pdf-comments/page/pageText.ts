// A PDF's text as the matcher reads it, page by page
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PdfPiece } from '../match/letters';

export type PageItem = PdfPiece & { x: number; width: number; height: number; font: string; angle: number };

/** the page's text items, one for each piece of its text layer; `page` counts from 0 */
export async function pageItems(pdf: PDFDocumentProxy, page: number): Promise<PageItem[]> {
	const { items } = await (await pdf.getPage(page + 1)).getTextContent();
	return items.flatMap((item) => {
		if (!('str' in item)) return [];
		const [a, b, c, d, x, y] = item.transform as number[];
		return [{ str: item.str, x, y, width: item.width, height: Math.hypot(c, d), font: item.fontName, angle: Math.atan2(b, a) }];
	});
}

/** a page at a time, so the pages' own reads get in between; null once `stopped` says the document went */
export async function wholeText(pdf: PDFDocumentProxy, stopped: () => boolean): Promise<PdfPiece[][] | null> {
	const pages: PdfPiece[][] = [];
	for (let page = 0; page < pdf.numPages; page++) {
		if (stopped()) return null;
		pages.push((await pageItems(pdf, page)).map(({ str, y }) => ({ str, y })));
	}
	return stopped() ? null : pages;
}
