import { flushSync } from 'svelte';

// Louis 2026-12-10: the project's controls leave a preview bar only when it has no room for them, after the bar's own
// groups have folded into its "...", and Compile never leaves it
export class ControlsFit {
	restInBar = $state(true);
	shown = $state(false);
	// bar width when the rest left; it comes back only past it, so a bar at one width does not flicker
	private leftAt = 0;

	/** on the controls' wrapper inside the preview bar */
	watch = (wrapper: HTMLElement) => {
		const bar = wrapper.closest<HTMLElement>('.preview-toolbar');
		if (!bar) return;
		const win = bar.ownerDocument.defaultView ?? window;
		this.shown = true;
		let frame = 0;
		// the bar's own groups fold in a frame callback and this follows from their mutation, ahead of the paint
		const settle = this.fit.bind(this, bar);
		function schedule() {
			if (!frame)
				frame = win.requestAnimationFrame(() => {
					frame = 0;
					settle();
				});
		}
		const resized = new ResizeObserver(schedule);
		resized.observe(bar);
		const changed = new MutationObserver(settle);
		changed.observe(bar, { childList: true, subtree: true, characterData: true, attributeFilter: ['data-folded-all'] });
		schedule();
		return () => {
			resized.disconnect();
			changed.disconnect();
			win.cancelAnimationFrame(frame);
			this.shown = false;
		};
	};

	/** the bar took something for a while that may have pushed the rest out */
	measureAgain(): void {
		this.restInBar = true;
	}

	private fit(bar: HTMLElement): void {
		const width = bar.clientWidth;
		if (this.restInBar) {
			const over = bar.scrollWidth > width + 1;
			if (over && bar.dataset.foldedAll === 'true') {
				this.leftAt = width;
				this.restInBar = false;
				flushSync();
			}
		} else if (width > this.leftAt + 8) {
			this.restInBar = true;
			flushSync();
		}
	}
}
