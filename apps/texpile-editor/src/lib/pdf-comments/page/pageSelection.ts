// The words selected in the PDF's text layer, as the pages' own pieces of text
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import type { PdfSpot } from '../source/pickInSource';

export type PageSelection = { from: PdfSpot; to: PdfSpot; text: string; range: Range };

/** the pages are in a shadow root, which keeps a selection of its own */
export function selectionIn(viewer: PDFViewerCore): Selection | null {
	const root = viewer.container.getRootNode() as { getSelection?: () => Selection | null };
	return root.getSelection?.() ?? viewer.container.ownerDocument.defaultView?.getSelection() ?? null;
}

function charAt(piece: HTMLElement, node: Node, offset: number): number {
	const before = piece.ownerDocument.createRange();
	before.selectNodeContents(piece);
	before.setEnd(node, offset);
	return before.toString().length;
}

export function pageSelection(viewer: PDFViewerCore): PageSelection | null {
	const selection = selectionIn(viewer);
	if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
	const range = selection.getRangeAt(0);
	let from: PdfSpot | null = null;
	let to: PdfSpot | null = null;
	for (let page = 0; page < viewer.pagesCount; page++) {
		const view = viewer.getPageView(page);
		if (!view || !range.intersectsNode(view.div)) continue;
		view.textPieces.forEach((element, piece) => {
			const text = element.textContent ?? '';
			if (!text || !element.isConnected || !range.intersectsNode(element)) return;
			const start = element.contains(range.startContainer) ? charAt(element, range.startContainer, range.startOffset) : 0;
			const end = element.contains(range.endContainer) ? charAt(element, range.endContainer, range.endOffset) : text.length;
			if (end <= start) return;
			from ??= { page, piece, char: start };
			to = { page, piece, char: end };
		});
	}
	const text = selection.toString();
	return from && to && text.trim() ? { from, to, text, range } : null;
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
