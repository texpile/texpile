// The pictures a page draws, as they are printed. SyncTeX has a scaled \includegraphics at the size of its file
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { getPdfJs } from '$lib/pdf-view';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import type { PageBox } from '$lib/workspace/syncTexPlaces';
import type { PictureTurn } from '../source/sourceObjects';
import type { PdfBox } from './stretchBoxes';

type Matrix = [number, number, number, number, number, number];
type State = { matrix: Matrix; clip: PdfBox };

const EVERYWHERE: PdfBox = [-Infinity, -Infinity, Infinity, Infinity];
const MARGIN = 2;

function times([a, b, c, d, e, f]: Matrix, m: Matrix): Matrix {
	return [
		a * m[0] + c * m[1],
		b * m[0] + d * m[1],
		a * m[2] + c * m[3],
		b * m[2] + d * m[3],
		a * m[4] + c * m[5] + e,
		b * m[4] + d * m[5] + f
	];
}

function boxThrough([a, b, c, d, e, f]: Matrix, [x0, y0, x1, y1]: PdfBox): PdfBox {
	const xs = [a * x0 + c * y0, a * x1 + c * y0, a * x0 + c * y1, a * x1 + c * y1].map((x) => x + e);
	const ys = [b * x0 + d * y0, b * x1 + d * y0, b * x0 + d * y1, b * x1 + d * y1].map((y) => y + f);
	return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function common(p: PdfBox, q: PdfBox): PdfBox {
	return [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.min(p[3], q[3])];
}

/** in the order they are drawn; what a picture file draws inside itself is left out */
async function drawnPictures(page: PDFPageProxy): Promise<PdfBox[]> {
	const pdfjs = await getPdfJs();
	if (!pdfjs) return [];
	const { OPS } = pdfjs;
	const { fnArray, argsArray } = await page.getOperatorList();
	const out: PdfBox[] = [];
	const saved: State[] = [];
	let state: State = { matrix: [1, 0, 0, 1, 0, 0], clip: EVERYWHERE };
	let clips = false;
	let forms = 0;
	// a transparent form has its box on the group around it, and a mask is no picture
	let group: Float32Array | null = null;
	fnArray.forEach((fn: number, i: number) => {
		const args = argsArray[i];
		switch (fn) {
			case OPS.save:
				saved.push(state);
				break;
			case OPS.paintFormXObjectEnd:
				forms--;
				state = saved.pop() ?? state;
				break;
			case OPS.restore:
				state = saved.pop() ?? state;
				break;
			case OPS.transform:
				state = { ...state, matrix: times(state.matrix, args as Matrix) };
				break;
			case OPS.clip:
			case OPS.eoClip:
				clips = true;
				break;
			case OPS.constructPath:
				if (clips && args[2]) state = { ...state, clip: common(state.clip, boxThrough(state.matrix, [...args[2]] as PdfBox)) };
				clips = false;
				break;
			case OPS.beginGroup:
				group = args[0].smask ? null : args[0].bbox;
				break;
			case OPS.paintFormXObjectBegin: {
				const bbox = args[1] ?? group;
				group = null;
				saved.push(state);
				const matrix = args[0] ? times(state.matrix, [...args[0]] as Matrix) : state.matrix;
				const clip = bbox ? common(state.clip, boxThrough(matrix, [...bbox] as PdfBox)) : state.clip;
				state = { matrix, clip };
				if (bbox && !forms) out.push(clip);
				forms++;
				break;
			}
			case OPS.paintImageXObject:
			case OPS.paintInlineImageXObject:
			case OPS.paintImageMaskXObject:
				if (!forms) out.push(common(state.clip, boxThrough(state.matrix, [0, 0, 1, 1])));
		}
	});
	return out;
}

/** the printed box of a picture whose line SyncTeX puts at `box`; the box may hold its neighbors too */
export async function printedPicture(viewer: PDFViewerCore, box: PageBox, turn: PictureTurn): Promise<PageBox> {
	const view = viewer.getPageView(box.page - 1);
	if (!viewer.document || !view) return box;
	const { x, top } = view.pdfOrigin;
	const foot = top - box.top - box.height;
	const pictures = await drawnPictures(await viewer.document.getPage(box.page));
	const inBox = pictures.filter(
		([x0, y0]) => y0 > foot - MARGIN && y0 < foot + box.height && x0 - x > box.left - MARGIN && x0 - x < box.left + box.width
	);
	if (!inBox.length) return box;
	const lowest = Math.min(...inBox.map(([, y0]) => Math.abs(y0 - foot)));
	const row = inBox.filter(([, y0]) => Math.abs(y0 - foot) < lowest + 1);
	const itself = turn.of % row.length ? row.find(([x0]) => Math.abs(x0 - x - box.left) < MARGIN) : row[turn.nth % row.length];
	const meant = itself ? [itself] : row;
	const x0 = Math.min(...meant.map((p) => p[0]));
	const y0 = Math.min(...meant.map((p) => p[1]));
	const x1 = Math.max(...meant.map((p) => p[2]));
	const y1 = Math.max(...meant.map((p) => p[3]));
	return { page: box.page, left: x0 - x, top: top - y1, width: x1 - x0, height: y1 - y0 };
}
