// the handle's drag runs on pointer events: during a native drag Windows holds back the wheel
import type { EditorView } from 'prosemirror-view';
import { NodeSelection } from 'prosemirror-state';
import { Autoscroll, pageScrollTarget } from '$lib/editor/canvas';
import { scrollParent } from '$lib/editor/visual/scrollParent';
import { FLOATING_BAR_BOTTOM } from '$lib/editor/floatingBar';
import { blockHandlePluginKey, dropHandleDrag, setHandleDragActive, showHandleDropLine } from './handleDrop';

const START_PX = 4;

export class HandleDrag {
	private readonly origin: { x: number; y: number };
	private point: { x: number; y: number };
	private started = false;
	private readonly autoscroll: Autoscroll;
	private readonly win: Window;
	private readonly scroller: HTMLElement | null;

	constructor(
		private readonly view: EditorView,
		private readonly pos: number,
		event: PointerEvent,
		private readonly hooks: { onStart: () => void; onEnd: () => void }
	) {
		this.origin = { x: event.clientX, y: event.clientY };
		this.point = this.origin;
		this.win = view.dom.ownerDocument.defaultView ?? window;
		this.scroller = scrollParent(view.dom);
		const { scroller } = this;
		this.autoscroll = new Autoscroll({
			targets: () => (scroller ? [pageScrollTarget(scroller)] : []),
			rerun: (point) => this.follow(point)
		});
		this.win.addEventListener('pointermove', this.onMove, true);
		this.win.addEventListener('pointerup', this.onUp, true);
		this.win.addEventListener('pointercancel', this.cancel, true);
		this.win.addEventListener('keydown', this.onKey, true);
		this.win.addEventListener('blur', this.cancel);
		this.win.document.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
	}

	private start(): void {
		this.started = true;
		const { view } = this;
		const selection = NodeSelection.create(view.state.doc, this.pos);
		view.dispatch(view.state.tr.setSelection(selection).setMeta(blockHandlePluginKey, { active: true, from: this.pos }));
		this.hooks.onStart();
	}

	// past the pane's edge, while it scrolls, the drop stays at the block the edge shows
	private inPane(point: { x: number; y: number }): { x: number; y: number } {
		if (!this.scroller) return point;
		const box = this.scroller.getBoundingClientRect();
		return { x: point.x, y: Math.min(Math.max(point.y, box.top + FLOATING_BAR_BOTTOM), box.bottom - 1) };
	}

	private follow(point: { x: number; y: number }): void {
		showHandleDropLine(this.view, this.inPane(point));
	}

	private readonly onMove = (event: PointerEvent): void => {
		this.point = { x: event.clientX, y: event.clientY };
		if (!this.started) {
			if (Math.hypot(this.point.x - this.origin.x, this.point.y - this.origin.y) < START_PX) return;
			this.start();
		}
		this.follow(this.point);
		this.autoscroll.update(this.point);
	};

	private readonly onScroll = (): void => {
		if (this.started) this.follow(this.point);
	};

	private readonly onUp = (event: PointerEvent): void => {
		if (this.started) dropHandleDrag(this.view, this.inPane({ x: event.clientX, y: event.clientY }));
		this.finish();
	};

	private readonly onKey = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape' || !this.started) return;
		event.preventDefault();
		event.stopPropagation();
		this.cancel();
	};

	readonly cancel = (): void => {
		if (this.started) setHandleDragActive(this.view, false);
		this.finish();
	};

	private finish(): void {
		this.autoscroll.stop();
		this.win.removeEventListener('pointermove', this.onMove, true);
		this.win.removeEventListener('pointerup', this.onUp, true);
		this.win.removeEventListener('pointercancel', this.cancel, true);
		this.win.removeEventListener('keydown', this.onKey, true);
		this.win.removeEventListener('blur', this.cancel);
		this.win.document.removeEventListener('scroll', this.onScroll, { capture: true });
		this.hooks.onEnd();
	}
}
