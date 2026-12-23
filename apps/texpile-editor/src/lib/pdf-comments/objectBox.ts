// Where a picture, a drawing or a table of the source prints
import { lineOf } from '$lib/comments/anchorLocate';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import type { PageBox } from '$lib/workspace/syncTexPlaces';
import { printedPicture } from './page/drawnPictures';
import type { PdfCommentsHost } from './pdfCommentsHost.svelte';
import type { SourceObject } from './source/sourceObjects';

export async function objectBox(
	host: PdfCommentsHost,
	viewer: PDFViewerCore,
	file: string,
	text: string,
	{ range, picture }: SourceObject
): Promise<PageBox | null> {
	const last = lineOf(text, range.to);
	// an environment's last line has the box of the text line it stands on as well
	const box = await host.boxOf(file, picture ? last : Math.max(lineOf(text, range.from), last - 1));
	return box && picture ? printedPicture(viewer, box, picture) : box;
}
