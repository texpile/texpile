/* eslint-disable @typescript-eslint/naming-convention -- keeps pdf.js's upstream class names */
/* Copyright 2024 Mozilla Foundation
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/** main viewer managing all pages in a scroll container; derivative work based on PDF.js pdf_viewer.js. */
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { EventBus } from './EventBus';
import { PDFPageView, PX_PER_PT_AT_100, RenderingStates } from './PDFPageView';
import { SimpleLinkService } from './SimpleLinkService';
import { PdfScripting } from './PdfScripting';
import { wheelZoomFactor } from '$lib/preview/zoom/wheelZoom';
import { keepPointUnder } from '$lib/preview/zoom/zoomAnchor';
import { jumpScrollShift } from '$lib/editor/jumpPlacement';

/** a zoom that follows the pane: the page is fitted again when the pane resizes or a document loads */
export type PdfFit = 'width' | 'page';

export type PDFViewerOptions = {
	container: HTMLElement;
	eventBus?: EventBus;
	initialScale?: number;
	initialFit?: PdfFit | null;
	initialRotation?: number;
	topInset?: number;
	/** SyncTeX inverse search: fired on double-click with the page + position in PDF points (top-left
	 *  origin), plus the double-clicked word so the editor can anchor the jump on the actual text. */
	onPageClick?: (page: number, x: number, y: number, selectText?: string) => void;
};

const DEFAULT_SCALE = 1.0;
const MIN_SCALE = 0.1;
const MAX_SCALE = 10.0;
const DEFAULT_SCALE_DELTA = 0.1;

// pages to render around the visible ones
const PAGES_TO_PRERENDER = 2;

// rendered pages kept alive outside the visible window (nearest-first), mirroring the
// page buffer pdf.js's own viewer uses; anything past this is torn down and re-renders
// lazily on scroll, so long sessions on big PDFs don't accumulate canvases forever
const RENDERED_PAGES_TO_KEEP = 15;

// page layout, mirroring renderer-styles.ts (.pdf-renderer-container padding + flex gap). The scroll
// model below reconstructs page offsets arithmetically (no per-page DOM reads on scroll), so these
// must track that CSS: the first page starts firstPageTop from the top, pages are PAGE_GAP apart,
// and each rendered height is floored (PDFPageView sets style.height = Math.floor(height)).
const PAGE_GAP = 16;
// the margin around the pages matches the gap between them (#199)
const CONTAINER_PAD = PAGE_GAP;

export class PDFViewerCore {
	readonly container: HTMLElement;
	readonly viewer: HTMLDivElement;
	readonly eventBus: EventBus;

	private pdfDocument: PDFDocumentProxy | null = null;
	private pages: PDFPageView[] = [];
	private currentScale: number;
	private currentRotation: number;
	private fit: PdfFit | null;
	private refitTimer: ReturnType<typeof setTimeout> | null = null;
	private readonly resizeObserver: ResizeObserver;
	/** 0-based page last reported as current; a page still fully on screen keeps that title */
	private reportedPage = 0;
	private scrollAbortController: AbortController | null = null;
	private renderingQueue: Set<number> = new Set();
	private isRendering = false;
	private lastScrollTop = 0;
	private scrollingDown = true;
	private pinchTimer: ReturnType<typeof setTimeout> | null = null;
	private onPageClick?: (page: number, x: number, y: number, selectText?: string) => void;
	private readonly topInset: number;

	private linkService: SimpleLinkService;
	private readonly scripting: PdfScripting;

	private get firstPageTop(): number {
		return this.topInset || CONTAINER_PAD;
	}

	constructor(options: PDFViewerOptions) {
		this.container = options.container;
		this.eventBus = options.eventBus ?? new EventBus();
		this.currentScale = options.initialScale ?? DEFAULT_SCALE;
		this.fit = options.initialFit ?? null;
		this.currentRotation = options.initialRotation ?? 0;
		this.onPageClick = options.onPageClick;
		this.topInset = options.topInset ?? 0;

		this.viewer = document.createElement('div');
		this.viewer.className = 'pdfViewer';
		this.container.appendChild(this.viewer);

		this.linkService = new SimpleLinkService({
			eventBus: this.eventBus
		});
		this.scripting = new PdfScripting(this.eventBus, this.viewer);

		this.setupScrollListener();
		this.setupInverseClick();
		this.setupPinchZoom();
		// after the resize settles: a divider drag would otherwise redraw the pages every frame
		this.resizeObserver = new ResizeObserver(() => {
			if (!this.fit) return;
			if (this.refitTimer) clearTimeout(this.refitTimer);
			this.refitTimer = setTimeout(() => this.refit(), 120);
		});
		this.resizeObserver.observe(this.container);
	}

	// a trackpad pinch arrives as ctrl+wheel
	private setupPinchZoom(): void {
		this.container.addEventListener(
			'wheel',
			(e) => {
				if (!(e.ctrlKey || e.metaKey) || !this.pages.length) return;
				e.preventDefault();
				this.zoomAt(this.currentScale * wheelZoomFactor(e), e.clientX, e.clientY);
			},
			{ passive: false, signal: this.scrollAbortController!.signal }
		);
	}

	// SyncTeX inverse search: a double-click on a page reports its position in PDF points
	private setupInverseClick(): void {
		this.viewer.addEventListener(
			'dblclick',
			(e) => {
				if (!this.onPageClick) return;
				const pageDiv = (e.target as HTMLElement)?.closest?.('.page') as HTMLElement | null;
				if (!pageDiv) return;
				const pageNumber = Number(pageDiv.getAttribute('data-page-number'));
				const pageView = this.pages[pageNumber - 1];
				if (!pageView) return;
				const rect = pageDiv.getBoundingClientRect();
				const { x, y } = pageView.pixelToPdf(e.clientX - rect.left, e.clientY - rect.top);
				// grab the word the double-click selected so the editor can snap to that exact text.
				// The pages live in a shadow root, so read the selection from there (ShadowRoot.getSelection
				// is non-standard but present in Chromium/Electron); fall back to the window selection.
				const root = pageDiv.getRootNode() as { getSelection?: () => Selection | null };
				const sel = root.getSelection?.() ?? window.getSelection?.();
				// a double-click selects one word; anything long or multi-line is a misbehaving or drag
				// selection, so send nothing rather than a garbage anchor
				let selectText: string | undefined = sel?.toString().trim() || undefined;
				if (selectText && (selectText.length > 80 || /\n/.test(selectText))) selectText = undefined;
				this.onPageClick(pageNumber, x, y, selectText);
			},
			{ signal: this.scrollAbortController!.signal }
		);
	}

	// SyncTeX forward search: scroll a box into view and flash a highlight over it.
	// (x, y) is the SyncTeX box origin: x = line start, y = baseline (not the top). Convert both
	// corners through the page transform (a size can't go through a rotating point transform) and
	// take their axis-aligned bounding rect, which stays correct on rotated pages.
	scrollToPosition(pageNumber: number, x: number, y: number, width = 0, height = 0): void {
		const pageView = this.pages[pageNumber - 1];
		if (!pageView) return;
		const a = pageView.pdfToPixel(x, y - height);
		const b = pageView.pdfToPixel(x + width, y);
		const left = Math.min(a.x, b.x);
		const topPx = Math.min(a.y, b.y);
		const boxW = Math.abs(b.x - a.x);
		const boxH = Math.abs(b.y - a.y);
		const pageRect = pageView.div.getBoundingClientRect();
		const contRect = this.container.getBoundingClientRect();
		const boxTop = pageRect.top + topPx;
		const shift = jumpScrollShift({ top: boxTop, bottom: boxTop + boxH }, contRect);
		if (shift != null) this.container.scrollTo({ top: Math.max(0, this.container.scrollTop + shift), behavior: 'smooth' });
		pageView.highlight(left, topPx, boxW, boxH);
	}

	private setupScrollListener(): void {
		this.scrollAbortController?.abort();
		this.scrollAbortController = new AbortController();

		// once a frame while the view moves, as pdf.js's own viewer does. Waiting for the scroll to rest drew
		// nothing through a fast scroll, and the pages came only after it stopped
		let frame = 0;
		const { signal } = this.scrollAbortController;
		this.container.addEventListener(
			'scroll',
			() => {
				if (frame) return;
				frame = requestAnimationFrame(() => {
					frame = 0;
					this.updateVisiblePages();
				});
			},
			{ signal }
		);
		signal.addEventListener('abort', () => cancelAnimationFrame(frame));
	}

	// callable repeatedly on the same instance: replaces the current document in place, so on a
	// recompile the old pages stay on screen through all the async work and the DOM swap below is
	// a single synchronous pass (no half-built frames, no loading state)
	async setDocument(pdfDocument: PDFDocumentProxy): Promise<void> {
		const numPages = pdfDocument.numPages;
		const [pdfPages, forms] = await Promise.all([
			Promise.all(Array.from({ length: numPages }, (_, i) => pdfDocument.getPage(i + 1))),
			this.scripting.formsOf(pdfDocument)
		]);

		this.cleanup();

		this.pdfDocument = pdfDocument;

		this.linkService.setDocument(pdfDocument);
		this.linkService.setViewer(this);

		for (const page of pdfPages) {
			const viewport = page.getViewport({
				scale: this.currentScale * PX_PER_PT_AT_100,
				rotation: this.currentRotation
			});

			const pageView = new PDFPageView({
				container: this.viewer,
				id: page.pageNumber,
				defaultViewport: viewport,
				eventBus: this.eventBus,
				scale: this.currentScale,
				rotation: this.currentRotation,
				linkService: this.linkService,
				forms
			});

			pageView.setPdfPage(page);
			this.pages.push(pageView);
		}
		void this.scripting.open(pdfDocument, forms);
		if (this.fit) this.applyScale(this.fitScale(this.fit) ?? this.currentScale);

		this.eventBus.dispatch('pagesloaded', { pagesCount: numPages });

		this.updateVisiblePages();
	}

	private getVisiblePages(): { first: number; last: number; ids: Set<number> } {
		const containerRect = this.container.getBoundingClientRect();
		const containerTop = this.container.scrollTop;
		const containerBottom = containerTop + containerRect.height;

		let firstVisible = -1;
		let lastVisible = -1;
		const visibleIds = new Set<number>();

		let top = this.firstPageTop;
		for (let i = 0; i < this.pages.length; i++) {
			const bottom = top + Math.floor(this.pages[i].height);

			if (bottom >= containerTop && top <= containerBottom) {
				if (firstVisible === -1) {
					firstVisible = i;
				}
				lastVisible = i;
				visibleIds.add(i + 1); // Page numbers are 1-indexed
			}

			top = bottom + PAGE_GAP;
		}

		return {
			first: firstVisible === -1 ? 0 : firstVisible,
			last: lastVisible === -1 ? 0 : lastVisible,
			ids: visibleIds
		};
	}

	// The page to call "current": the one with the largest share of itself on screen, as pdf.js
	// does. The top-most visible page was the old answer, and a short document's last page can
	// never be that: with nothing below it to scroll it up to the top, the counter stopped one
	// short. A page still fully on screen stays current, so a zoomed-out view showing several
	// whole pages does not flip between them on every scroll tick.
	private mostVisiblePage(): number {
		const viewTop = this.container.scrollTop;
		const viewBottom = viewTop + this.container.clientHeight;
		let best = 0;
		let bestShare = -1;
		let top = this.firstPageTop;
		for (let i = 0; i < this.pages.length; i++) {
			const h = Math.floor(this.pages[i].height);
			const bottom = top + h;
			const shown = Math.min(bottom, viewBottom) - Math.max(top, viewTop);
			if (shown > 0 && h > 0) {
				if (i === this.reportedPage && shown >= h) return i;
				const share = shown / h;
				if (share > bestShare) {
					best = i;
					bestShare = share;
				}
			}
			top = bottom + PAGE_GAP;
		}
		return best;
	}

	private updateVisiblePages(): void {
		if (!this.pdfDocument || this.pages.length === 0) return;

		const visible = this.getVisiblePages();
		this.reportedPage = this.mostVisiblePage();

		const startPage = Math.max(0, visible.first - PAGES_TO_PRERENDER);
		const endPage = Math.min(this.pages.length - 1, visible.last + PAGES_TO_PRERENDER);
		const top = this.container.scrollTop;
		if (top !== this.lastScrollTop) this.scrollingDown = top > this.lastScrollTop;
		this.lastScrollTop = top;

		// what is on screen first, then the pages ahead in the direction of the scroll, then those behind. Made
		// anew each time: a page scrolled past before its turn came is dropped, not drawn ahead of these
		const ahead: number[] = [];
		const behind: number[] = [];
		for (let k = 1; k <= PAGES_TO_PRERENDER; k++) {
			(this.scrollingDown ? ahead : behind).push(visible.last + k);
			(this.scrollingDown ? behind : ahead).push(visible.first - k);
		}
		const onScreen = Array.from({ length: visible.last - visible.first + 1 }, (_, k) => visible.first + k);
		this.renderingQueue = new Set(
			[...onScreen, ...ahead, ...behind].filter(
				(i) => i >= 0 && i < this.pages.length && this.pages[i].renderingState === RenderingStates.INITIAL
			)
		);

		this.evictHiddenPages(startPage, endPage);
		this.processRenderingQueue();

		this.eventBus.dispatch('updateviewarea', {
			location: {
				pageNumber: this.reportedPage + 1,
				scale: this.currentScale,
				rotation: this.currentRotation
			}
		});
	}

	// cap memory: rendered pages far from the visible window get torn down (canvas + text +
	// annotation layers) beyond a nearest-first keep buffer. The placeholder div keeps its size,
	// so layout and scroll position don't move, and evicted pages re-render like any INITIAL
	// page on scroll. Only FINISHED pages are touched, so an in-flight draw is never yanked.
	private evictHiddenPages(startPage: number, endPage: number): void {
		const outside: { index: number; distance: number }[] = [];
		for (let i = 0; i < this.pages.length; i++) {
			if (i >= startPage && i <= endPage) continue;
			if (this.pages[i].renderingState !== RenderingStates.FINISHED) continue;
			outside.push({ index: i, distance: i < startPage ? startPage - i : i - endPage });
		}
		if (outside.length <= RENDERED_PAGES_TO_KEEP) return;

		outside.sort((a, b) => a.distance - b.distance);
		for (const { index } of outside.slice(RENDERED_PAGES_TO_KEEP)) {
			this.renderingQueue.delete(index);
			this.pages[index].reset();
		}
	}

	private async processRenderingQueue(): Promise<void> {
		if (this.isRendering || this.renderingQueue.size === 0) return;

		this.isRendering = true;

		while (this.renderingQueue.size > 0) {
			const pageIndex = this.renderingQueue.values().next().value as number;
			this.renderingQueue.delete(pageIndex);

			const page = this.pages[pageIndex];
			if (page && page.renderingState === RenderingStates.INITIAL) {
				await page.draw();
			}
		}

		this.isRendering = false;
	}

	get scale(): number {
		return this.currentScale;
	}

	set scale(value: number) {
		this.fit = null;
		this.applyScale(value);
	}

	get fitMode(): PdfFit | null {
		return this.fit;
	}

	// reports even an unchanged scale, because the fit mode may have changed
	private applyScale(value: number): void {
		const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
		const changed = newScale !== this.currentScale;
		this.currentScale = newScale;
		if (changed) this.updatePages({ scale: newScale });
		this.eventBus.dispatch('scalechanged', { scale: newScale, fit: this.fit });
		if (changed) this.updateVisiblePages();
	}

	get rotation(): number {
		return this.currentRotation;
	}

	set rotation(value: number) {
		const newRotation = ((value % 360) + 360) % 360;
		if (newRotation === this.currentRotation) return;

		this.currentRotation = newRotation;
		this.updatePages({ rotation: newRotation });

		this.eventBus.dispatch('rotationchanged', { rotation: newRotation });
		this.updateVisiblePages();
	}

	// re-render only what's on screen; every other page just gets its box resized and drops any
	// stale raster (lazy), so one zoom doesn't re-rasterize the whole document at once
	private updatePages(props: { scale?: number; rotation?: number }): void {
		const visible = this.getVisiblePages();
		const start = Math.max(0, visible.first - PAGES_TO_PRERENDER);
		const end = Math.min(this.pages.length - 1, visible.last + PAGES_TO_PRERENDER);

		for (let i = 0; i < this.pages.length; i++) {
			this.pages[i].update({ ...props, lazy: i < start || i > end });
		}
	}

	/** a pinch: the pages resize around the point at once, and are drawn sharp once it pauses */
	zoomAt(value: number, x: number, y: number): void {
		const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
		if (newScale === this.currentScale) return;
		this.fit = null;
		keepPointUnder(
			this.container,
			this.pages.map((p) => p.div),
			x,
			y,
			() => {
				this.currentScale = newScale;
				for (const page of this.pages) page.stretch(newScale);
			}
		);
		this.eventBus.dispatch('scalechanged', { scale: newScale, fit: null });
		if (this.pinchTimer) clearTimeout(this.pinchTimer);
		this.pinchTimer = setTimeout(() => this.settlePinch(), 150);
	}

	private settlePinch(): void {
		this.pinchTimer = null;
		const visible = this.getVisiblePages();
		const start = Math.max(0, visible.first - PAGES_TO_PRERENDER);
		const end = Math.min(this.pages.length - 1, visible.last + PAGES_TO_PRERENDER);
		this.pages.forEach((page, i) => page.settle(i < start || i > end));
		this.updateVisiblePages();
	}

	zoomIn(): void {
		this.scale = this.currentScale + DEFAULT_SCALE_DELTA;
	}

	zoomOut(): void {
		this.scale = this.currentScale - DEFAULT_SCALE_DELTA;
	}

	/** the scale at which the top-visible page fits the container (minus the page padding); null with nothing to fit */
	private fitScale(fit: PdfFit): number | null {
		if (!this.pages.length) return null;
		const anchor = this.getScrollAnchor();
		const page = this.pages[(anchor ? anchor.page : 1) - 1] ?? this.pages[0];
		const availW = this.container.clientWidth - 2 * CONTAINER_PAD;
		const availH = this.container.clientHeight - this.firstPageTop - CONTAINER_PAD;
		if (!page.width || availW <= 0) return null;
		if (fit === 'width') return this.currentScale * (availW / page.width);
		if (!page.height || availH <= 0) return null;
		return this.currentScale * Math.min(availW / page.width, availH / page.height);
	}

	private refit(): void {
		this.refitTimer = null;
		const scale = this.fit && this.fitScale(this.fit);
		if (!scale || Math.abs(scale - this.currentScale) < 0.001) return;
		const anchor = this.getScrollAnchor();
		this.applyScale(scale);
		if (anchor) this.restoreScrollAnchor(anchor);
	}

	fitWidth(): void {
		this.fit = 'width';
		const scale = this.fitScale('width');
		if (scale) this.applyScale(scale);
	}

	/** fit page means see it whole, so it also lands on the page's top */
	fitPage(): void {
		this.fit = 'page';
		const anchor = this.getScrollAnchor();
		const scale = this.fitScale('page');
		if (!scale) return;
		this.applyScale(scale);
		this.restoreScrollAnchor({ page: anchor ? anchor.page : 1, fraction: 0 });
	}

	rotateClockwise(): void {
		this.rotation = this.currentRotation + 90;
	}

	rotateCounterClockwise(): void {
		this.rotation = this.currentRotation - 90;
	}

	scrollToPage(pageNumber: number): void {
		if (pageNumber < 1 || pageNumber > this.pages.length) return;

		const pageView = this.pages[pageNumber - 1];
		// asked for by name, so it is current from here even if a neighbour shows more of itself
		this.reportedPage = pageNumber - 1;
		pageView.div.scrollIntoView({ behavior: 'smooth', block: 'start' });

		this.eventBus.dispatch('pagechanged', { pageNumber });
	}

	// layout-independent scroll position: the top-visible page + how far into it (fraction of the
	// page's height) the top of the view sits, below any floating bar. Survives a reload where the
	// page count / heights shift.
	getScrollAnchor(): { page: number; fraction: number } | null {
		if (!this.pages.length) return null;
		const scrollTop = this.container.scrollTop + this.topInset;
		let top = this.firstPageTop;
		for (let i = 0; i < this.pages.length; i++) {
			const h = Math.floor(this.pages[i].height);
			if (scrollTop < top + h + PAGE_GAP || i === this.pages.length - 1) {
				return { page: i + 1, fraction: (scrollTop - top) / Math.max(1, h) };
			}
			top += h + PAGE_GAP; // inter-page gap, matching getVisiblePages
		}
		return null;
	}

	restoreScrollAnchor(anchor: { page: number; fraction: number }): void {
		if (!this.pages.length) return;
		const idx = Math.min(Math.max(0, anchor.page - 1), this.pages.length - 1);
		let top = this.firstPageTop;
		for (let i = 0; i < idx; i++) top += Math.floor(this.pages[i].height) + PAGE_GAP;
		this.container.scrollTop = Math.max(0, top + anchor.fraction * Math.floor(this.pages[idx].height) - this.topInset);
		this.updateVisiblePages();
	}

	// resolves once every currently-visible page has rasterized (ceiling so a slow render can't
	// stall the caller): lets a view transition hold the old pixels until the new ones exist,
	// so a cross-fade reveals content instead of blank page boxes
	waitForVisiblePages(ceilingMs = 500): Promise<void> {
		const pending = () => {
			const { ids } = this.getVisiblePages();
			return [...ids].some((id) => this.pages[id - 1]?.renderingState !== RenderingStates.FINISHED);
		};
		if (!this.pages.length || !pending()) return Promise.resolve();
		return new Promise((resolve) => {
			let done = false;
			const finish = () => {
				if (done) return;
				done = true;
				this.eventBus.off('pagerendered', check);
				resolve();
			};
			function check() {
				if (!pending()) finish();
			}
			this.eventBus.on('pagerendered', check);
			setTimeout(finish, ceilingMs);
		});
	}

	/** the document on screen; null between the old one's teardown and the next */
	get document(): PDFDocumentProxy | null {
		return this.pdfDocument;
	}

	get pagesCount(): number {
		return this.pages.length;
	}

	get currentPageNumber(): number {
		return this.mostVisiblePage() + 1;
	}

	getPageView(pageIndex: number): PDFPageView | undefined {
		return this.pages[pageIndex];
	}

	cleanup(): void {
		this.scripting.close();
		for (const page of this.pages) {
			page.destroy();
		}
		this.pages = [];
		this.renderingQueue.clear();

		this.viewer.innerHTML = '';

		// free the worker-side resources of the outgoing document; the viewer instance now
		// outlives many documents (one per recompile), so skipping this would leak per compile
		void this.pdfDocument?.loadingTask.destroy().catch(() => {});
		this.pdfDocument = null;
	}

	destroy(): void {
		if (this.pinchTimer) clearTimeout(this.pinchTimer);
		if (this.refitTimer) clearTimeout(this.refitTimer);
		this.resizeObserver.disconnect();
		this.scrollAbortController?.abort();
		this.cleanup();
		this.eventBus.destroy();
		this.viewer.remove();
	}
}
