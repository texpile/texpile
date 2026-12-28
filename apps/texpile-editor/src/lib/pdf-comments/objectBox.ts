// Where a picture, a drawing or a table of the source prints
import { lineOf } from '$lib/comments/anchorLocate';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import type { PageBox } from '$lib/workspace/syncTexPlaces';
import { printedPicture } from './page/drawnPictures';
import type { PdfCommentsHost } from './pdfCommentsHost.svelte';
import { drawingNamed } from './source/drawingInput';
import type { SourceObject } from './source/sourceObjects';

/** SyncTeX gives the call's own line the box of the whole float, and the drawing's lines the drawing's */
async function drawingBox(host: PdfCommentsHost, file: string, name: string): Promise<PageBox | null> {
	const folder = file.slice(0, file.lastIndexOf('/') + 1);
	for (const drawing of new Set([folder + name, name])) {
		const text = await host.readText(drawing);
		if (text !== null) return host.boxOf(drawing, Math.max(1, lineOf(text, text.trimEnd().length) - 1));
	}
	return null;
}

export async function objectBox(
	host: PdfCommentsHost,
	viewer: PDFViewerCore,
	file: string,
	text: string,
	{ range, picture }: SourceObject
): Promise<PageBox | null> {
	const name = drawingNamed(text.slice(range.from, range.to));
	if (name) return drawingBox(host, file, name);
	const last = lineOf(text, range.to);
	// an environment's last line has the box of the text line it stands on as well
	const box = await host.boxOf(file, picture ? last : Math.max(lineOf(text, range.from), last - 1));
	return box && picture ? printedPicture(viewer, box, picture) : box;
}
