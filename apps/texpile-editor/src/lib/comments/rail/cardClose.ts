import type { TransitionConfig } from 'svelte/transition';
import { cubicOut } from 'svelte/easing';
import { motionMs } from '$lib/motion';

/** a decided card fades and slides toward the edge as it closes */
export function closeCard(_node: HTMLElement, decided: () => boolean): TransitionConfig {
	if (!decided()) return { duration: 0 };
	return {
		duration: motionMs('normal'),
		easing: cubicOut,
		css: (t) => `opacity: ${t}; transform: translateX(${(1 - t) * 24}px)`
	};
}
