import type { TransitionConfig } from 'svelte/transition';
import { slide } from 'svelte/transition';
import { expoOut } from 'svelte/easing';
import { motionMs } from '$lib/motion';

// expoOut is the curve of --motion-ease, cubic-bezier(0.16, 1, 0.3, 1), which a Svelte transition cannot take as a string
/** a tree's children sliding open and shut under their row, as the sidebar sections fold */
export function treeFold(node: Element): TransitionConfig {
	return slide(node, { duration: motionMs(), easing: expoOut });
}
