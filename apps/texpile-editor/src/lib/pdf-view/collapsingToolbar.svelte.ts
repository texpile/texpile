// A toolbar's overflow behavior: control groups fold in a fixed order (components/overflow) and the "..." menu holds
// the folded ones. A runes class so the toolbar just binds its elements and reads `hidden`/`menu.open`.
import { OverflowFit } from '$lib/components/overflow/overflowFit.svelte';
import { AnchoredMenu } from './anchoredMenu.svelte';

export class CollapsingToolbar {
	readonly menu = new AnchoredMenu('end');
	readonly fit: OverflowFit;

	/** `order` is read live: a bar whose groups come and go still collapses the right ones */
	constructor(private readonly order: () => readonly string[]) {
		this.fit = new OverflowFit(() => this.order().length);
	}

	get row(): HTMLElement | undefined {
		return this.fit.row;
	}

	set row(el: HTMLElement | undefined) {
		this.fit.row = el;
	}

	get hidden(): Set<string> {
		return new Set(this.order().slice(0, this.fit.collapsed));
	}

	get anyCollapsed(): boolean {
		return this.fit.collapsed > 0;
	}

	get allCollapsed(): boolean {
		return this.fit.allCollapsed;
	}

	/** a floating bar's width never grows to bring a group back */
	refit(): void {
		this.fit.refit();
	}
}
