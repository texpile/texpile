// a drag out of the canvas runs on pointer events, played to the canvas's drag handling as drag events: during a native
// drag Windows holds back the wheel. They are never dispatched, so nothing else on the page takes them for a real drag
import type { Slice } from 'prosemirror-model';
import type { VisualView } from '../../contracts/viewTypes';

type ClientPoint = { x: number; y: number };

const IMAGE_LINES = 3;

// the words the drop puts down; the clipboard's text is the source, with the blocks a fragment was cut from
function droppedWords(slice: Slice): string {
	const { content } = slice;
	return content.textBetween(0, content.size, '\n', (leaf) => leaf.type.spec.leafText?.(leaf) ?? '');
}

/** the words dragged, at 75% alpha by the pointer's corner */
function dragImage(doc: Document, text: string): HTMLElement | null {
	if (!text.trim()) return null;
	const image = doc.body.appendChild(doc.createElement('div'));
	image.className = 'canvas-drag-image';
	image.textContent = text.split('\n').filter(Boolean).slice(0, IMAGE_LINES).join('\n');
	Object.assign(image.style, {
		position: 'fixed',
		top: '0',
		left: '0',
		zIndex: '1000',
		maxWidth: '420px',
		whiteSpace: 'pre-wrap',
		overflow: 'hidden',
		maxHeight: '96px',
		padding: '2px 4px',
		opacity: '0.75',
		font: '14px var(--base-font-family, sans-serif)',
		pointerEvents: 'none'
	});
	return image;
}

export class PointerDrag {
	private point: ClientPoint;
	private modifiers: MouseEvent;
	private readonly transfer = new DataTransfer();
	private readonly win: Window;
	private image: HTMLElement | null = null;

	/** `event` is the move that started it */
	constructor(
		private readonly view: VisualView,
		private readonly doc: Document,
		private readonly scroller: () => HTMLElement,
		private readonly playEvent: (event: DragEvent) => void,
		event: MouseEvent
	) {
		this.point = { x: event.clientX, y: event.clientY };
		this.modifiers = event;
		this.win = doc.defaultView ?? window;
	}

	/** false when nothing took the drag */
	start(): boolean {
		this.play('dragstart');
		const { dragging } = this.view;
		if (!dragging) return false;
		const { doc } = this;
		this.image = dragImage(doc, droppedWords(dragging.slice));
		doc.documentElement.classList.add('pm-text-drag');
		this.win.addEventListener('mousemove', this.onMove, true);
		this.win.addEventListener('mouseup', this.onUp, true);
		this.win.addEventListener('keydown', this.onKey, true);
		this.win.addEventListener('blur', this.cancel);
		doc.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
		this.follow();
		return true;
	}

	private play(type: string): void {
		const { x, y } = this.point;
		const { ctrlKey, altKey, shiftKey, metaKey } = this.modifiers;
		const init = { clientX: x, clientY: y, ctrlKey, altKey, shiftKey, metaKey, bubbles: true, cancelable: true };
		this.playEvent(new DragEvent(type, { ...init, dataTransfer: this.transfer }));
	}

	private follow(): void {
		if (this.image) this.image.style.transform = `translate(${this.point.x}px, ${this.point.y}px)`;
		this.play('dragover');
	}

	private readonly onMove = (event: MouseEvent): void => {
		this.point = { x: event.clientX, y: event.clientY };
		this.modifiers = event;
		this.follow();
	};

	// the wheel scrolls the pane under a still pointer
	private readonly onScroll = (): void => this.play('dragover');

	private readonly onUp = (event: MouseEvent): void => {
		this.point = { x: event.clientX, y: event.clientY };
		this.modifiers = event;
		const box = this.scroller().getBoundingClientRect();
		const { x, y } = this.point;
		if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) this.play('drop');
		this.finish();
	};

	private readonly onKey = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		this.cancel();
	};

	readonly cancel = (): void => this.finish();

	private finish(): void {
		this.play('dragend');
		this.image?.remove();
		this.image = null;
		const { doc } = this;
		doc.documentElement.classList.remove('pm-text-drag');
		this.win.removeEventListener('mousemove', this.onMove, true);
		this.win.removeEventListener('mouseup', this.onUp, true);
		this.win.removeEventListener('keydown', this.onKey, true);
		this.win.removeEventListener('blur', this.cancel);
		doc.removeEventListener('scroll', this.onScroll, { capture: true });
	}
}
