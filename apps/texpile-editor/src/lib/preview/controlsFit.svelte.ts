// Louis 2026-12-10: the project's controls leave a preview bar only when it has no room for them, after the bar's own
// groups have folded into its "...", and Compile never leaves it
export class ControlsFit {
	restInBar = $state(true);
	// bar width when the rest left; it comes back only past it, so a bar at one width does not flicker
	private leftAt = 0;
	private frame = 0;

	/** on the controls' wrapper inside the preview bar */
	watch = (wrapper: HTMLElement) => {
		const bar = wrapper.closest<HTMLElement>('.preview-toolbar');
		if (!bar) return;
		const win = bar.ownerDocument.defaultView ?? window;
		const schedule = () => {
			if (!this.frame) this.frame = win.requestAnimationFrame(() => this.fit(bar));
		};
		const resized = new ResizeObserver(schedule);
		resized.observe(bar);
		const changed = new MutationObserver(schedule);
		changed.observe(bar, { childList: true, subtree: true, characterData: true, attributeFilter: ['data-folded-all'] });
		schedule();
		return () => {
			resized.disconnect();
			changed.disconnect();
			if (this.frame) win.cancelAnimationFrame(this.frame);
			this.frame = 0;
		};
	};

	private fit(bar: HTMLElement): void {
		this.frame = 0;
		const width = bar.clientWidth;
		if (this.restInBar) {
			const over = bar.scrollWidth > width + 1;
			if (over && bar.dataset.foldedAll === 'true') {
				this.leftAt = width;
				this.restInBar = false;
			}
		} else if (width > this.leftAt + 8) this.restInBar = true;
	}
}
