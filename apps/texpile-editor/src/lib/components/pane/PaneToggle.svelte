<script lang="ts" module>
	import type { Component } from 'svelte';

	export type PaneToggleProps = {
		icon: Component;
		onclick: () => void;
		label: string;
		/** which way it hangs off the rule: a rail at the window's edge hangs inward */
		hang?: 'both' | 'right' | 'left';
	};
</script>

<script lang="ts">
	import { tip } from '$lib/components/tooltip.svelte';
	import { revealNear } from './revealNear';

	const props: PaneToggleProps = $props();
	const Icon = $derived(props.icon);
	const place = $derived(props.hang === 'right' ? 'left-0' : props.hang === 'left' ? 'right-0' : 'left-1/2 -translate-x-1/2');
</script>

<!-- shown while the rule is lit or the pointer is on the rule near it: across, it stays clear of the scrollbar beside it -->
<button
	{@attach revealNear({ x: 0, y: 56 })}
	class="bg-surface-300-700 hover:bg-primary-500 group pointer-events-auto absolute top-1/2 z-30 flex h-[72px] w-[7px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-white opacity-0 transition duration-(--motion-fast) group-has-[[data-lit]:hover]/split:opacity-100 focus-visible:opacity-100 data-near:opacity-100 {place}"
	onmousedown={(e) => e.preventDefault()}
	onclick={props.onclick}
	use:tip={props.label}
	aria-label={props.label}
>
	<span
		class="bg-surface-500-600 group-hover:bg-primary-500 pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-full transition-colors"
	></span>
	<Icon class="relative size-3.5 shrink-0" />
</button>
