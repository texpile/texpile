// Renders a PDF's first page to a blob URL an <img> can display: \includegraphics{fig.pdf} is
// the dominant figure format in papers, and the image node view is <img>-based, so PDF figures
// showed the not-found placeholder even when the file existed. Uses the pdf pane's shared
// worker; each document is destroyed after its one render, which the singleton's non-adopting
// getPdfDocument makes safe. Rendered once per URL for the session - the blob is a snapshot,
// a regenerated figure shows after the file is reopened.
import { getPdfDocument, pdfCanvas } from '$lib/pdf-view';
import { figureRasterScale } from './pdfRasterScale';

const cache = new Map<string, Promise<string | null>>();
const pageSizes = new Map<string, { w: number; h: number }>();

export function pdfPageSize(blobUrl: string): { w: number; h: number } | null {
	return pageSizes.get(blobUrl) ?? null;
}

/** blob URL of the PDF's first page, or null when it cannot be loaded or rendered. */
export function pdfPageImageUrl(url: string): Promise<string | null> {
	let hit = cache.get(url);
	if (!hit) {
		hit = render(url).catch(() => {
			cache.delete(url); // a failed render can be transient (file mid-write): allow a retry
			return null;
		});
		cache.set(url, hit);
	}
	return hit;
}

/** the PDF's first page as a PNG, with the page's size in points; drawn anew on every call */
export async function pdfPagePicture(
	url: string,
	scaleFor: (width: number, height: number) => number
): Promise<{ blob: Blob; width: number; height: number } | null> {
	const task = await getPdfDocument(url);
	if (!task) return null;
	const doc = await task.promise;
	try {
		const page = await doc.getPage(1);
		const base = page.getViewport({ scale: 1 });
		const viewport = page.getViewport({ scale: scaleFor(base.width, base.height) });
		const canvas = pdfCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
		const ctx = canvas.getContext('2d');
		if (!ctx) return null;
		// print intent: the display intent chunks its work through requestAnimationFrame, which a
		// hidden or minimized window never fires - the render just hangs there. this is a one-shot
		// offscreen rasterization, progressive display buys nothing.
		await page.render({ canvasContext: ctx, viewport, canvas, intent: 'print' }).promise;
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
		return blob && { blob, width: base.width, height: base.height };
	} finally {
		void task.destroy();
	}
}

async function render(url: string): Promise<string | null> {
	const picture = await pdfPagePicture(url, figureRasterScale);
	if (!picture) return null;
	const shown = URL.createObjectURL(picture.blob);
	pageSizes.set(shown, { w: picture.width, h: picture.height });
	return shown;
}
