// Draws the pages' selected text as one shape. The browser's own highlight is a box per piece of text, and they
// overlap in a formula
import type { PDFViewerCore } from '../pdf-viewer/PDFViewerCore';
import { lineBoxes, type Box } from './lineBoxes';
import { selectedPieces, selectionIn, type SelectedPiece } from './selectedPieces';
import { selectionPath } from './selectionPath';

const SVG = 'http://www.w3.org/2000/svg';
const LAYER = 'selectionShape';

/** from the page as it is read to the page as it is turned */
function turnOf(div: HTMLElement, width: number, height: number): DOMMatrix {
	switch (div.dataset.mainRotation) {
		case '90':
			return new DOMMatrix([0, 1, -1, 0, width, 0]);
		case '180':
			return new DOMMatrix([-1, 0, 0, -1, width, height]);
		case '270':
			return new DOMMatrix([0, -1, 1, 0, 0, height]);
		default:
			return new DOMMatrix();
	}
}

function boxThrough(turn: DOMMatrix, x0: number, y0: number, x1: number, y1: number): Box {
	const a = turn.transformPoint({ x: x0, y: y0 });
	const b = turn.transformPoint({ x: x1, y: y1 });
	return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
}

export class SelectionPainter {
	private readonly stop = new AbortController();
	private readonly layers = new Map<number, SVGSVGElement>();

	constructor(private readonly viewer: PDFViewerCore) {
		viewer.container.ownerDocument.addEventListener('selectionchange', this.paint, { signal: this.stop.signal });
		viewer.eventBus.on('pagerendered', this.paint);
		viewer.eventBus.on('rotationchanged', this.clear);
	}

	destroy(): void {
		this.stop.abort();
		this.viewer.eventBus.off('pagerendered', this.paint);
		this.viewer.eventBus.off('rotationchanged', this.clear);
		this.clear();
	}

	private readonly clear = () => this.keep(new Map());

	private readonly paint = () => {
		const pages = Map.groupBy(selectedPieces(this.viewer, selectionIn(this.viewer)), ({ page }) => page);
		this.keep(pages);
		for (const [page, pieces] of pages) this.paintPage(page, pieces);
	};

	private keep(pages: ReadonlyMap<number, unknown>): void {
		for (const [page, layer] of this.layers) {
			if (pages.has(page)) continue;
			layer.remove();
			this.layers.delete(page);
		}
	}

	private paintPage(page: number, pieces: SelectedPiece[]): void {
		const { div } = this.viewer.getPageView(page)!;
		const at = div.getBoundingClientRect();
		const turn = turnOf(div, at.width, at.height);
		const back = turn.inverse();
		const boxes = pieces.flatMap(({ element, range }): Box[] => {
			// text at an angle keeps the browser's highlight
			if (!element.textContent?.trim() || element.style.getPropertyValue('--rotate')) return [];
			const r = range.getBoundingClientRect();
			if (!r.width || !r.height) return [];
			return [boxThrough(back, r.left - at.left, r.top - at.top, r.right - at.left, r.bottom - at.top)];
		});
		const layer = this.layerOf(page, div);
		// scales with the page while it is zoomed
		layer.setAttribute('viewBox', `0 0 ${at.width} ${at.height}`);
		const path = layer.firstElementChild!;
		path.setAttribute('transform', turn.toString());
		path.setAttribute('d', selectionPath(lineBoxes(boxes)));
	}

	private layerOf(page: number, div: HTMLElement): SVGSVGElement {
		const known = this.layers.get(page);
		if (known?.parentNode === div) return known;
		const layer = div.ownerDocument.createElementNS(SVG, 'svg');
		layer.classList.add(LAYER);
		layer.append(div.ownerDocument.createElementNS(SVG, 'path'));
		div.append(layer);
		this.layers.set(page, layer);
		return layer;
	}
}
