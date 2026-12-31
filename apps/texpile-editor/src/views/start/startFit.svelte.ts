// keeps the start screen free of a scroll bar: its two lists show as many rows as the window has room for
import { tick } from 'svelte';
import { motionMs } from '$lib/motion';
import { startRowsIn, type StartLists } from './startRoom';

type StartListState = { total: number; open: boolean };

function heightOf(el: Element | null | undefined): number {
	return el?.getBoundingClientRect().height ?? 0;
}

function sumOf(els: Iterable<Element>): number {
	let height = 0;
	for (const el of els) height += heightOf(el);
	return height;
}

/** a section's height without the rows of its list, folded or not */
function chromeOf(card: Element, list: keyof StartLists): number {
	const content = card.querySelector(`[data-start-list=${list}] [data-start-fold-content]`);
	return content ? heightOf(content) - sumOf(content.querySelectorAll('[data-start-rows]')) : 0;
}

export class StartFit {
	/** a folded list keeps the rows it would open with */
	shown = $state.raw<StartLists>({ recents: 5, projects: 5 });
	row = $state(32);
	more = $state(20);
	folding = $state(false);
	private card?: HTMLElement;
	private foldEnds?: ReturnType<typeof setTimeout>;

	constructor(private readonly lists: () => { recents: StartListState; projects: StartListState }) {}

	/** moving parts count with the height they have now, so it comes out the same halfway through a fold */
	private measure = () => {
		const card = this.card;
		if (!card) return;
		const around = card.parentElement!;
		this.row = heightOf(card.querySelector('[data-start-row]')) || this.row;
		this.more = heightOf(card.querySelector('[data-start-more]')) || this.more;
		const padding = getComputedStyle(around);
		const available = heightOf(around.parentElement) - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom);
		// one pixel in hand for layout snapping
		const room = available - (heightOf(card) - sumOf(card.querySelectorAll('[data-start-fold]'))) - 1;
		const chrome = { recents: chromeOf(card, 'recents'), projects: chromeOf(card, 'projects') };
		const { recents, projects } = this.lists();
		const row = this.row;
		const more = this.more;
		function rowsWith(open: Record<keyof StartLists, boolean>): StartLists {
			const left = room - (open.recents ? chrome.recents : 0) - (open.projects ? chrome.projects : 0);
			return startRowsIn(left, row, more, { recents: open.recents ? recents.total : 0, projects: open.projects ? projects.total : 0 });
		}
		const next = {
			recents: rowsWith({ recents: true, projects: projects.open }).recents,
			projects: rowsWith({ recents: recents.open, projects: true }).projects
		};
		if (next.recents !== this.shown.recents || next.projects !== this.shown.projects) this.shown = next;
	};

	/** folds or opens one list, the other giving way in the same move */
	fold = async (toggle: () => void): Promise<void> => {
		const ms = motionMs();
		this.folding = ms > 0;
		toggle();
		await tick();
		this.measure();
		clearTimeout(this.foldEnds);
		this.foldEnds = setTimeout(() => (this.folding = false), ms);
	};

	/** action for the card; measures it against the frame it scrolls in and the padding around it */
	attach = (card: HTMLElement) => {
		this.card = card;
		// not a ResizeObserver on the card: the rows it changes would resize the card inside its own callback
		const content = new MutationObserver(this.measure);
		content.observe(card, { childList: true, subtree: true });
		const size = new ResizeObserver(this.measure);
		size.observe(card.parentElement!.parentElement!);
		return {
			destroy: () => {
				content.disconnect();
				size.disconnect();
				clearTimeout(this.foldEnds);
			}
		};
	};
}
