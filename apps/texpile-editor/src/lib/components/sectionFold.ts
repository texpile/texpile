import { tick } from 'svelte';
import type { TransitionConfig } from 'svelte/transition';
import { motionMs } from '$lib/motion';

/** opens or folds a sidebar section, its height moving between the two while its neighbours give way */
export async function foldSection(section: HTMLElement | undefined, open: boolean, toggle: () => void): Promise<void> {
	const from = section?.getBoundingClientRect().height;
	toggle();
	await tick();
	const ms = motionMs();
	if (!section || from === undefined || !ms) return;
	// a closing body stays on screen for the fold (keepForFold), so the closed section ends at its header
	const box = section.getBoundingClientRect();
	const to = open ? box.height : (section.firstElementChild?.getBoundingClientRect().bottom ?? box.top) - box.top;
	const easing = getComputedStyle(section).getPropertyValue('--motion-ease') || 'ease-out';
	// data-folding: its scroller's bar would flash for the fold (in-data-folding:overflow-hidden)
	section.setAttribute('data-folding', '');
	const fold = section.animate([{ flex: `0 0 ${from}px` }, { flex: `0 0 ${to}px` }], { duration: ms, easing });
	fold.onfinish = fold.oncancel = () => section.removeAttribute('data-folding');
}

/** a section's body stays while the section folds over it */
export function keepForFold(_node: Element): TransitionConfig {
	return { duration: motionMs() };
}
