// One PDF view's comments: the button over a selection, the comment being written and the thread that is open
import { settings } from '$lib/settings';
import type { CommentThread } from '$lib/comments/log';
import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
import { findSource, type FoundSource, type PdfTarget, type SourceMiss } from '../findSource';
import { MarksPainter, type ThreadPlace } from '../page/marksPainter';
import { selectionIn } from '$lib/pdf-view/selection/selectedPieces';
import { pageSelection, spotAt } from '../page/pageSelection';
import type { PdfCommentsHost } from '../pdfCommentsHost.svelte';
import { PdfMarks } from '../pdfMarks.svelte';
import type { PageStretch } from '../source/placeOnPages';
import { around, type PaneRect } from './cardSpot';

/** the mark of the comment being written */
export const PENDING = 'pending';

type Writing = { state: 'finding' } | { state: 'missed'; why: SourceMiss } | { state: 'writing'; source: FoundSource };

export class PdfCommentSession {
	/** the end of the selection, in the window's pixels, while the button is offered there */
	button = $state.raw<DOMRect | null>(null);
	writing = $state.raw<Writing | null>(null);
	open = $state<string | null>(null);
	/** counts what moves the marks under the cards: a scroll, a zoom, a repaint */
	moved = $state(0);
	private pending = $state.raw<ThreadPlace | null>(null);
	private readonly marks: PdfMarks;
	private readonly painter: MarksPainter;
	private readonly stop = new AbortController();
	private turn = 0;

	constructor(
		readonly host: PdfCommentsHost,
		readonly viewer: PDFViewerCore
	) {
		this.marks = new PdfMarks(host, viewer);
		this.painter = new MarksPainter(viewer, this.touch);
		const { signal } = this.stop;
		viewer.container.addEventListener('scroll', this.touch, { signal, passive: true });
		viewer.container.addEventListener('pointerup', () => setTimeout(() => this.offerButton()), { signal });
		viewer.container.addEventListener('click', (e) => this.openAt(e), { signal });
		viewer.container.ownerDocument.addEventListener(
			'selectionchange',
			() => {
				if (this.button && selectionIn(viewer)?.isCollapsed !== false) this.button = null;
			},
			{ signal }
		);
		viewer.eventBus.on('scalechanged', this.touch);
		viewer.eventBus.on('pagesloaded', this.newDocument);
	}

	destroy(): void {
		this.stop.abort();
		this.viewer.eventBus.off('scalechanged', this.touch);
		this.viewer.eventBus.off('pagesloaded', this.newDocument);
		this.closeThread();
		this.painter.destroy();
		this.marks.destroy();
	}

	private readonly touch = () => void this.moved++;

	private readonly newDocument = () => {
		this.marks.newDocument();
		this.button = null;
		this.cancel();
		void this.marks.follow(this.host.threads);
	};

	follow(threads: CommentThread[]): void {
		if (this.viewer.document) void this.marks.follow(threads);
	}

	/** draws what is known now; read in an effect, so a change draws again */
	paint(): void {
		const places = this.pending ? new Map([...this.marks.places, [PENDING, this.pending]]) : this.marks.places;
		const strong = this.open ?? this.host.comments.selected;
		this.painter.show(places, new Set([PENDING, ...(strong ? [strong] : [])]));
	}

	get thread(): CommentThread | null {
		return this.host.threads.find((t) => t.id === this.open) ?? null;
	}

	/** the pane's box around a thread's marks; null while its page is not drawn */
	marksIn(id: string, pane: DOMRect): PaneRect | null {
		void this.moved;
		return around(
			this.painter.marksOf(id).map((mark) => mark.getBoundingClientRect()),
			pane
		);
	}

	private offerButton(): void {
		const words = this.host.offered && settings.current.commentPill !== false ? pageSelection(this.viewer) : null;
		const boxes = words ? [...words.range.getClientRects()].filter((r) => r.width > 1) : [];
		this.button = boxes[boxes.length - 1] ?? null;
	}

	private openAt(event: MouseEvent): void {
		if (selectionIn(this.viewer)?.isCollapsed === false) return;
		const id = this.painter.threadAt(event.clientX, event.clientY);
		if (!id || id === PENDING) return this.closeThread();
		this.open = id;
		this.host.comments.selected = id;
	}

	closeThread(): void {
		if (this.open && this.host.comments.selected === this.open) this.host.comments.selected = null;
		this.open = null;
	}

	/** what a comment begun by the menu at a point of the window stands on */
	targetAt(x: number, y: number): PdfTarget | null {
		if (!this.host.offered) return null;
		const selected = pageSelection(this.viewer);
		if (selected) return { words: { from: selected.from, to: selected.to }, point: null, whole: false };
		const spot = spotAt(this.viewer, x, y);
		if (!spot) return null;
		const { page, piece } = spot;
		const text = piece === null ? '' : (this.viewer.getPageView(page)!.textPieces[piece].textContent ?? '');
		const words = piece === null ? null : { from: { page, piece, char: 0 }, to: { page, piece, char: text.length } };
		return { words, point: { page, ...spot.at }, whole: true };
	}

	beginOnSelection(): void {
		const selected = pageSelection(this.viewer);
		if (selected) void this.begin({ words: { from: selected.from, to: selected.to }, point: null, whole: false });
	}

	async begin(target: PdfTarget): Promise<void> {
		const turn = ++this.turn;
		this.button = null;
		this.closeThread();
		if (!(await this.host.ensureName()) || turn !== this.turn) return;
		this.pending = this.placeOfTarget(target);
		this.writing = { state: 'finding' };
		selectionIn(this.viewer)?.removeAllRanges();
		const source = await findSource(this.host, this.viewer, target).catch((err): SourceMiss => {
			console.error('Could not look a place of the PDF up in the source:', err);
			return 'unknown';
		});
		if (turn !== this.turn) return;
		if (typeof source === 'string') {
			this.writing = { state: 'missed', why: source };
			return;
		}
		this.writing = { state: 'writing', source };
		const place = await this.marks.placeOf(source.file, source.text, source.range);
		if (place && turn === this.turn) this.pending = place;
	}

	private placeOfTarget({ words, point }: PdfTarget): ThreadPlace {
		if (!words) return { box: { page: point!.page + 1, left: point!.x, top: point!.y, width: 0, height: 0 } };
		const stretches: PageStretch[] = [];
		for (let { page } = words.from; page <= words.to.page; page++) {
			const last = Math.max(0, this.viewer.getPageView(page)!.textPieces.length - 1);
			stretches.push({
				from: page === words.from.page ? words.from : { page, piece: 0, char: 0 },
				to: page === words.to.page ? words.to : { page, piece: last, char: Infinity }
			});
		}
		return { stretches };
	}

	cancel(): void {
		this.turn++;
		this.writing = null;
		this.pending = null;
	}

	async submit(body: string): Promise<void> {
		const { writing, pending } = this;
		if (writing?.state !== 'writing') return;
		const { file, anchor } = writing.source;
		const id = await this.host.comments.openOn(file, anchor, body);
		// the mark stays where it was written; a new document looks for it by its words
		if (id && pending) this.marks.set(id, pending);
		this.cancel();
	}
}
