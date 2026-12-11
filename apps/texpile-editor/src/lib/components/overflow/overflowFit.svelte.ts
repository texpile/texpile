// One way every toolbar folds: the last items go into its "..." while the row overflows, and each comes back once the
// row has the room it took. Each step is laid out and measured before the next, all ahead of the paint
import { flushSync } from 'svelte';
import { roomLeftIn } from './rowRoom';

export class OverflowFit {
	row = $state<HTMLElement>();
	collapsed = $state(0);
	// what folding each item freed, "..." and dividers included
	private freed: number[] = [];
	private frame = 0;
	private settling = false;
	private changed: MutationObserver | null = null;

	/** `count` is how many items may fold, read live */
	constructor(private readonly count: () => number) {
		$effect(() => {
			const el = this.row;
			if (!el) return;
			const resized = new ResizeObserver(this.schedule);
			resized.observe(el);
			// an item can grow at the same row width: the live preview's status text arrives after the first fit
			const changed = new MutationObserver(this.settle);
			changed.observe(el, { childList: true, subtree: true, characterData: true });
			this.changed = changed;
			this.schedule();
			return () => {
				resized.disconnect();
				changed.disconnect();
				this.changed = null;
				cancelAnimationFrame(this.frame);
				this.frame = 0;
			};
		});
	}

	get allCollapsed(): boolean {
		return this.collapsed >= this.count();
	}

	/** the items changed: what each freed is measured again */
	refit(): void {
		this.freed = [];
		this.schedule();
	}

	// settling inside the resize observer's own callback loops it, so a resize settles in the frame callbacks
	private schedule = () => {
		if (!this.frame)
			this.frame = requestAnimationFrame(() => {
				this.frame = 0;
				this.settle();
			});
	};

	private settle = () => {
		const el = this.row;
		if (!el || this.settling) return;
		this.settling = true;
		let folded = false;
		try {
			for (let step = 0; step < 2 * this.count() + 2; step++) {
				const change = this.step(el, folded);
				if (!change) break;
				folded ||= change === 'fold';
			}
		} finally {
			// its own steps are not news to it
			this.changed?.takeRecords();
			this.settling = false;
		}
	};

	/** one fold or restore, laid out at once; null once the row is as it should be. Nothing comes back after a fold in
	 *  the same settle, so a row whose overflow the room misreads cannot flip forever */
	private step(el: HTMLElement, folded: boolean): 'fold' | 'restore' | null {
		const room = roomLeftIn(el);
		if (el.scrollWidth > el.clientWidth + 1) {
			if (this.collapsed >= this.count()) return null;
			this.collapsed++;
			flushSync();
			this.freed[this.collapsed] = roomLeftIn(el) - room;
			return 'fold';
		}
		// an item never measured comes back on trial and folds again, measured, if the row overflows
		if (folded || this.collapsed === 0 || this.freed[this.collapsed] > room + 0.5) return null;
		this.collapsed--;
		flushSync();
		return 'restore';
	}
}
