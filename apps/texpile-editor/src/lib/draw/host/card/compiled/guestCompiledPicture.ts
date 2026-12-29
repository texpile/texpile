// a picture as the PDF compiled in the browser prints it
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { guestRelPath } from '$lib/collab/sessionProvider';
import { pictureOfCard } from '../../anchor/figureAnchors';
import { pictureLines, regionFromBoxes } from './pictureRegion';
import { renderPictureCrop, type PictureCrop } from './renderPictureCrop';

export async function guestCompiledPicture(file: string, picture: string, index: number): Promise<PictureCrop | null> {
	const compiled = collabGuest.pdfCopy.compiledHere;
	const rel = guestRelPath(file);
	const text = compiled?.texts[rel];
	if (!compiled || !text) return null;
	const span = pictureOfCard(file, text, { index, source: picture });
	// edited since the compile
	if (!span || text.slice(span.from, span.to) !== picture.trim()) return null;
	const { first, last } = pictureLines(text, span.from, span.to);
	const boxes = [first, last].flatMap((line) => compiled.syncTex.forward(rel, line) ?? []);
	const region = regionFromBoxes(boxes.map(({ page, x, y, w, h }) => ({ ok: true, page, h: x, v: y, width: w, height: h })));
	return region && renderPictureCrop(compiled.url, compiled.url, 0, region);
}
