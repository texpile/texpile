import type { PdfZoom } from '$lib/pdf-view';
import { layout, updateLayout } from '$lib/storage/layout';

let timer: ReturnType<typeof setTimeout> | undefined;

// once the zoom rests: a pinch reports every step
export function rememberPdfZoom(zoom: PdfZoom): void {
	clearTimeout(timer);
	timer = setTimeout(() => {
		if (layout.current.pdfZoom !== zoom) updateLayout({ pdfZoom: zoom });
	}, 300);
}
