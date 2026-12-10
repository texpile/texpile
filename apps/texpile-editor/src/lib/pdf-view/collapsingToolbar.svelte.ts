// A toolbar's overflow behavior: collapse control groups (in a fixed order) while the row
// overflows, restore them as width returns, and run the "..." menu that holds the collapsed ones.
// A runes class so the toolbar just binds its elements and reads `hidden`/`menu.open`.
import { AnchoredMenu } from './anchoredMenu.svelte';
import { roomLeftIn } from './toolbarRoom';

export class CollapsingToolbar {
	row = $state<HTMLDivElement>();
	readonly menu = new AnchoredMenu('end');
	private collapsed = $state(0);

	get hidden(): Set<string> {
		return new Set(this.order().slice(0, this.collapsed));
	}

	// what each folded group took in the row, measured as it folded; it comes back once the row has that room
	private groupWidth: number[] = [];
	private justRestored = false;
	private frame = 0;

	/** `order` is read live: a bar whose groups come and go still collapses the right ones */
	constructor(
		private readonly order: () => readonly string[],
		private readonly menuStays: () => boolean = () => false
	) {
		this.attachEffects();
	}

	get anyCollapsed(): boolean {
		return this.collapsed > 0;
	}

	get allCollapsed(): boolean {
		return this.collapsed >= this.order().length;
	}

	private schedule = () => {
		if (this.frame) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			this.fit();
		});
	};

	/** a floating bar's width never grows to bring a group back */
	refit(): void {
		this.groupWidth = [];
		this.schedule();
	}

	private fit() {
		const el = this.row;
		if (!el) return;
		const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
		const over = el.scrollWidth > el.clientWidth + 1;
		const restored = this.justRestored;
		this.justRestored = false;
		if (over && this.collapsed < this.order().length) {
			const group = el.querySelector(`[data-group="${CSS.escape(this.order()[this.collapsed])}"]`);
			const known = this.groupWidth[this.collapsed + 1];
			// a group that overflowed the moment it came back (a divider it brings, say) needs that much more
			this.groupWidth[this.collapsed + 1] =
				restored && Number.isFinite(known)
					? known + el.scrollWidth - el.clientWidth
					: group
						? group.getBoundingClientRect().width + gap
						: NaN;
			this.collapsed++;
			this.schedule();
			return;
		}
		if (over || this.collapsed === 0) return;
		const need = this.groupWidth[this.collapsed];
		// the last group back takes the "..." away with it
		const dots =
			this.collapsed === 1 && !this.menuStays() ? (this.menu.button?.parentElement?.getBoundingClientRect().width ?? 0) + gap : 0;
		// an unmeasured group comes back on trial, and folds again measured if the row overflows
		if (Number.isFinite(need) && need > roomLeftIn(el) + dots - 2) return;
		this.justRestored = true;
		this.collapsed--;
		this.schedule();
	}

	private attachEffects(): void {
		$effect(() => {
			const el = this.row;
			if (!el) return;
			const ro = new ResizeObserver(this.schedule);
			ro.observe(el);
			// a group can grow at the same row width: the live preview's status text arrives after the first fit
			const mo = new MutationObserver(this.schedule);
			mo.observe(el, { childList: true, subtree: true, characterData: true });
			this.schedule();
			return () => {
				ro.disconnect();
				mo.disconnect();
				if (this.frame) cancelAnimationFrame(this.frame);
				this.frame = 0;
			};
		});
	}
}
