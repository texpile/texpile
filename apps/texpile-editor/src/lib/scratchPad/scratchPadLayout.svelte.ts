// the scratch pad's height, which follows the drag and is stored once it ends
import { layout, updateLayout } from '$lib/storage/layout';
import { startDrag, nudgeOnKey, clampTo } from '$lib/workspace/paneResize';

/** two lines */
const PAD_MIN = 52;
/** of the explorer's column, so the file tree keeps some room */
const PAD_MAX_SHARE = 0.6;

class ScratchPadLayout {
	height = $state(layout.current.scratchPadHeight);
	/** the explorer's column, which bounds the drag */
	private column: HTMLElement | null = null;

	private clamp(h: number): number {
		const column = this.column?.getBoundingClientRect().height ?? Infinity;
		return Math.round(clampTo(PAD_MIN, Math.max(PAD_MIN, column * PAD_MAX_SHARE))(h));
	}

	private apply = (h: number) => (this.height = this.clamp(h));
	private commit = () => updateLayout({ scratchPadHeight: this.height });

	startResize = (e: MouseEvent) => {
		this.column = (e.currentTarget as HTMLElement).parentElement;
		const startY = e.clientY;
		const startH = this.height;
		// drag up = taller
		startDrag(e, { compute: (ev) => startH + startY - ev.clientY, apply: this.apply, commit: this.commit });
	};

	resizeByKey = (e: KeyboardEvent) => {
		this.column = (e.currentTarget as HTMLElement).parentElement;
		nudgeOnKey(e, { keys: ['ArrowDown', 'ArrowUp'], step: 20, current: () => this.height, apply: this.apply, commit: this.commit });
	};
}

export const scratchPadLayout = new ScratchPadLayout();
