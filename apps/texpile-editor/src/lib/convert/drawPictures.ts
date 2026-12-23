// The pictures a format cannot show, a PDF or an SVG, drawn as PNGs at print resolution
import { pdfPagePicture } from '$lib/editor/visual/extensions/image/pdfImageSource';
import { fileService } from '$lib/files/service/fileService';

export type PictureToDraw = { kind: 'pdf' | 'svg'; path?: string; dataUri?: string };
export type DrawnPicture = { png: Uint8Array; widthPt: number } | null;

const PT_PER_PX = 0.75;
const PRINT_SCALE = 300 / 72;
const MAX_EDGE = 3000;

function printScale(widthPt: number, heightPt: number): number {
	return Math.min(PRINT_SCALE, MAX_EDGE / Math.max(widthPt, heightPt, 1));
}

async function drawSvg(url: string): Promise<{ blob: Blob; width: number } | null> {
	const image = new Image();
	image.crossOrigin = 'anonymous';
	image.src = url;
	await image.decode();
	const width = image.naturalWidth * PT_PER_PX;
	const height = image.naturalHeight * PT_PER_PX;
	const scale = printScale(width, height);
	const canvas = document.createElement('canvas');
	canvas.width = Math.ceil(width * scale);
	canvas.height = Math.ceil(height * scale);
	canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	return blob && { blob, width };
}

async function drawPicture(picture: PictureToDraw): Promise<DrawnPicture> {
	const url = picture.dataUri ?? fileService.fileUrl(picture.path ?? '');
	const drawn = picture.kind === 'pdf' ? await pdfPagePicture(url, printScale) : await drawSvg(url);
	return drawn && { png: new Uint8Array(await drawn.blob.arrayBuffer()), widthPt: drawn.width };
}

/** one at a time, for memory; null where a picture could not be drawn */
export async function drawPictures(pictures: PictureToDraw[]): Promise<DrawnPicture[]> {
	const drawn: DrawnPicture[] = [];
	for (const picture of pictures) drawn.push(await drawPicture(picture).catch(() => null));
	return drawn;
}
