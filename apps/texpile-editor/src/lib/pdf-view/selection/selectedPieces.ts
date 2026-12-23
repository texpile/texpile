// The pieces of the pages' text a selection covers
import type { PDFViewerCore } from '../pdf-viewer/PDFViewerCore';

/** `piece` is the item's place in the page's text, `range` the selected part of its element */
export type SelectedPiece = { page: number; piece: number; element: HTMLElement; range: Range };

/** the pages are in a shadow root, which keeps a selection of its own */
export function selectionIn(viewer: PDFViewerCore): Selection | null {
	const root = viewer.container.getRootNode() as { getSelection?: () => Selection | null };
	return root.getSelection?.() ?? viewer.container.ownerDocument.defaultView?.getSelection() ?? null;
}

export function selectedPieces(viewer: PDFViewerCore, selection: Selection | null): SelectedPiece[] {
	if (!selection || selection.isCollapsed || !selection.rangeCount) return [];
	const range = selection.getRangeAt(0);
	const found: SelectedPiece[] = [];
	for (let page = 0; page < viewer.pagesCount; page++) {
		const view = viewer.getPageView(page);
		if (!view || !range.intersectsNode(view.div)) continue;
		view.textPieces.forEach((element, piece) => {
			if (!element.textContent || !element.isConnected || !range.intersectsNode(element)) return;
			const part = element.ownerDocument.createRange();
			part.selectNodeContents(element);
			if (element.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
			if (element.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
			if (!part.collapsed) found.push({ page, piece, element, range: part });
		});
	}
	return found;
}
