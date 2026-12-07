import { observe } from '$lib/runes/observe.svelte';
import { settings } from '$lib/settings';

// Windows turns the system's reduced motion on with Animation effects off, so Off is there to have animations anyway
const systemReduced = matchMedia('(prefers-reduced-motion: reduce)');

function applyReduceMotion(): void {
	const choice = settings.current.reduceMotion ?? 'auto';
	const reduced = choice === 'on' || (choice === 'auto' && systemReduced.matches);
	document.documentElement.toggleAttribute('data-reduce-motion', reduced);
}

export function watchReduceMotion(): void {
	observe(() => settings.current.reduceMotion, applyReduceMotion);
	systemReduced.addEventListener('change', applyReduceMotion);
}
