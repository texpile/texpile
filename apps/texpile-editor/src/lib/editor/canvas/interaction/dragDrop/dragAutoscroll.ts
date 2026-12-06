// a drag held at the pane's top or bottom edge scrolls it, over the floating bar and past the pane too
import { Autoscroll } from '../pointer/autoscroll';
import { pageScrollTarget } from '../pointer/pageScrollTarget';

type ClientPoint = { x: number; y: number };

export class DragAutoscroll {
	private readonly autoscroll: Autoscroll;
	private watching = false;

	constructor(
		private readonly doc: Document,
		scroller: () => HTMLElement,
		rerun: (point: ClientPoint) => void
	) {
		this.autoscroll = new Autoscroll({ targets: () => [pageScrollTarget(scroller())], rerun });
	}

	/** a drag reached the canvas: from here on its every move over the window counts */
	follow(): void {
		if (this.watching) return;
		this.watching = true;
		this.doc.addEventListener('dragover', this.onOver, true);
		this.doc.addEventListener('dragleave', this.onLeave, true);
		this.doc.addEventListener('drop', this.stop, true);
		this.doc.addEventListener('dragend', this.stop, true);
	}

	update(point: ClientPoint): void {
		this.autoscroll.update(point);
	}

	private readonly onOver = (event: DragEvent): void => this.update({ x: event.clientX, y: event.clientY });

	// a dragleave between two elements is inside the window; the one out of the window is at or past its edge
	private readonly onLeave = (event: DragEvent): void => {
		const win = this.doc.defaultView;
		if (!win) return;
		const { clientX: x, clientY: y } = event;
		if (x <= 0 || y <= 0 || x >= win.innerWidth - 1 || y >= win.innerHeight - 1) this.stop();
	};

	readonly stop = (): void => {
		this.autoscroll.stop();
		if (!this.watching) return;
		this.watching = false;
		this.doc.removeEventListener('dragover', this.onOver, true);
		this.doc.removeEventListener('dragleave', this.onLeave, true);
		this.doc.removeEventListener('drop', this.stop, true);
		this.doc.removeEventListener('dragend', this.stop, true);
	};
}
