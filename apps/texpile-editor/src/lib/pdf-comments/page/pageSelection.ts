// The words selected in the PDF's text layer, as the pages' own pieces of text
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import { selectedPieces, selectionIn } from '$lib/pdf-view/selection/selectedPieces';
import type { PdfSpot } from '../source/pickInSource';

export type PageSelection = { from: PdfSpot; to: PdfSpot; text: string; range: Range };

function charAt(piece: HTMLElement, node: Node, offset: number): number {
	const before = piece.ownerDocument.createRange();
	before.selectNodeContents(piece);
	before.setEnd(node, offset);
	return before.toString().length;
}

export function pageSelection(viewer: PDFViewerCore): PageSelection | null {
	const selection = selectionIn(viewer);
	const pieces = selectedPieces(viewer, selection);
	const first = pieces[0];
	const last = pieces[pieces.length - 1];
	const text = selection?.toString() ?? '';
	if (!selection || !first || !text.trim()) return null;
	return {
		from: { page: first.page, piece: first.piece, char: charAt(first.element, first.range.startContainer, first.range.startOffset) },
		to: { page: last.page, piece: last.piece, char: charAt(last.element, last.range.endContainer, last.range.endOffset) },
		text,
		range: selection.getRangeAt(0)
	};
}

/** the page under a point of the window and the piece of text there, if any */
export function spotAt(
	viewer: PDFViewerCore,
	x: number,
	y: number
): { page: number; piece: number | null; at: { x: number; y: number } } | null {
	for (let page = 0; page < viewer.pagesCount; page++) {
		const view = viewer.getPageView(page)!;
		const box = view.div.getBoundingClientRect();
		if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
		const piece = view.textPieces.findIndex((element) => {
			if (!element.textContent?.trim() || !element.isConnected) return false;
			const r = element.getBoundingClientRect();
			return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
		});
		return { page, piece: piece < 0 ? null : piece, at: view.pixelToPdf(x - box.left, y - box.top) };
	}
	return null;
}
