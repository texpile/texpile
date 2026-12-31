// keeps the start screen free of a scroll bar: its two lists show as many rows as the window has room for
import { startRowsIn } from './startRoom';

function heightOf(el: Element): number {
	return el.getBoundingClientRect().height;
}

export class StartFit {
	shown = $state.raw({ recents: 5, projects: 5 });
	private row = 32;
	private more = 20;

	/** `total`: the length of each list, 0 for a folded one */
	constructor(private readonly total: () => { recents: number; projects: number }) {}

	/** action for the card; measures it against the frame it scrolls in and the padding around it */
	attach = (card: HTMLElement) => {
		const around = card.parentElement!;
		const frame = around.parentElement!;
		const measure = () => {
			const rows = [...card.querySelectorAll('[data-start-row]')];
			const mores = [...card.querySelectorAll('[data-start-more]')];
			if (rows.length) this.row = heightOf(rows[0]);
			if (mores.length) this.more = heightOf(mores[0]);
			const padding = getComputedStyle(around);
			const fixed = heightOf(card) - rows.length * this.row - mores.length * this.more;
			// one pixel in hand for layout snapping
			const room = heightOf(frame) - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom) - fixed - 1;
			const next = startRowsIn(room, this.row, this.more, this.total());
			if (next.recents !== this.shown.recents || next.projects !== this.shown.projects) this.shown = next;
		};
		// not a ResizeObserver on the card: the rows it changes would resize the card inside its own callback
		const content = new MutationObserver(measure);
		content.observe(card, { childList: true, subtree: true });
		const size = new ResizeObserver(measure);
		size.observe(frame);
		return {
			destroy: () => {
				content.disconnect();
				size.disconnect();
			}
		};
	};
}
