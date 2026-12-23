// The comment marks on the pages: a layer in each page between its picture and its text, in shares of the page so a
// zoom moves nothing
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import { RenderingStates } from '$lib/pdf-view/pdf-viewer/PDFPageView';
import type { PageBox } from '$lib/workspace/syncTexPlaces';
import type { PageStretch } from '../source/placeOnPages';
import { glyphWidths, type GlyphWidths } from './glyphWidths';
import { pageItems, type PageItem } from './pageText';
import { stretchBoxes } from './stretchBoxes';

/** where a thread stands on the pages: its words, or the box of a picture */
export type ThreadPlace = { stretches: PageStretch[]; box?: undefined } | { box: PageBox; stretches?: undefined };

type PageFacts = { items: PageItem[]; widths: GlyphWidths };
type Share = { left: number; top: number; width: number; height: number };

const LAYER = 'commentMarks';

export class MarksPainter {
	private places = new Map<string, ThreadPlace>();
	private focused: ReadonlySet<string> = new Set();
	private readonly facts = new Map<number, Promise<PageFacts>>();
	private readonly painting = new Map<number, number>();

	constructor(
		private readonly viewer: PDFViewerCore,
		private readonly onPainted: () => void
	) {
		viewer.eventBus.on('pagerendered', this.paintRendered);
		viewer.eventBus.on('rotationchanged', this.paintAll);
		viewer.eventBus.on('pagesloaded', this.forgetPages);
	}

	/** the threads to mark and those drawn stronger */
	show(places: Map<string, ThreadPlace>, focused: ReadonlySet<string>): void {
		this.places = places;
		this.focused = focused;
		this.paintAll();
	}

	/** a thread's marks on the pages drawn now, in reading order */
	marksOf(id: string): HTMLElement[] {
		return [...this.viewer.viewer.querySelectorAll<HTMLElement>(`.${LAYER} > [data-thread="${CSS.escape(id)}"]`)];
	}

	/** the thread marked at a point of the window, the shortest where several overlap */
	threadAt(x: number, y: number): string | null {
		const hits = [...this.viewer.viewer.querySelectorAll<HTMLElement>(`.${LAYER} > [data-thread]`)].filter((mark) => {
			const r = mark.getBoundingClientRect();
			return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
		});
		const size = (mark: HTMLElement) => this.marksOf(mark.dataset.thread!).reduce((n, m) => n + m.offsetWidth * m.offsetHeight, 0);
		return hits.sort((a, b) => size(a) - size(b))[0]?.dataset.thread ?? null;
	}

	destroy(): void {
		this.viewer.eventBus.off('pagerendered', this.paintRendered);
		this.viewer.eventBus.off('rotationchanged', this.paintAll);
		this.viewer.eventBus.off('pagesloaded', this.forgetPages);
		this.viewer.viewer.querySelectorAll(`.${LAYER}`).forEach((layer) => layer.remove());
	}

	private readonly forgetPages = () => this.facts.clear();
	private readonly paintRendered = (evt: Record<string, unknown>) => void this.paint((evt.pageNumber as number) - 1);
	private readonly paintAll = () => {
		for (let page = 0; page < this.viewer.pagesCount; page++) void this.paint(page);
	};

	private factsOf(page: number): Promise<PageFacts> | null {
		const pdf = this.viewer.document;
		if (!pdf) return null;
		const known = this.facts.get(page);
		if (known) return known;
		const facts = (async () => {
			const [items, widths] = await Promise.all([pageItems(pdf, page), pdf.getPage(page + 1).then(glyphWidths)]);
			return { items, widths };
		})();
		this.facts.set(page, facts);
		return facts;
	}

	private async paint(page: number): Promise<void> {
		const view = this.viewer.getPageView(page);
		if (!view) return;
		const here = [...this.places].filter(([, p]) => (p.box ? p.box.page === page + 1 : p.stretches.some((s) => s.from.page === page)));
		let layer = view.div.querySelector<HTMLElement>(`.${LAYER}`);
		// a page not drawn yet is painted when it is
		if (view.renderingState !== RenderingStates.FINISHED && !layer) return;
		const turn = (this.painting.get(page) ?? 0) + 1;
		this.painting.set(page, turn);
		if (!here.length) {
			layer?.remove();
			if (layer) this.onPainted();
			return;
		}
		const facts = await this.factsOf(page)?.catch(() => null);
		if (!facts || this.painting.get(page) !== turn || this.viewer.getPageView(page) !== view) return;
		const marks = here.flatMap(([id, place]) => {
			const boxes = place.box
				? [view.shareOf(cornersOf(place.box, view))]
				: place.stretches
						.filter((s) => s.from.page === page)
						.flatMap((s) => stretchBoxes(facts.items, s, facts.widths).map((box) => view.shareOf(box)));
			return boxes.map((box) => this.mark(view.div.ownerDocument, id, box));
		});
		layer = view.div.querySelector<HTMLElement>(`.${LAYER}`);
		if (!layer) {
			layer = view.div.ownerDocument.createElement('div');
			layer.className = LAYER;
			view.div.appendChild(layer);
		}
		layer.replaceChildren(...marks);
		this.onPainted();
	}

	private mark(doc: Document, id: string, box: Share): HTMLElement {
		const mark = doc.createElement('div');
		mark.dataset.thread = id;
		mark.className = this.focused.has(id) ? 'commentMark focused' : 'commentMark';
		mark.style.left = percent(box.left);
		mark.style.top = percent(box.top);
		mark.style.width = percent(box.width);
		mark.style.height = percent(box.height);
		return mark;
	}
}

function percent(share: number): string {
	return `${share * 100}%`;
}

function cornersOf(box: PageBox, view: { pdfOrigin: { x: number; top: number } }): [number, number, number, number] {
	const { x, top } = view.pdfOrigin;
	return [x + box.left, top - box.top - box.height, x + box.left + box.width, top - box.top];
}
