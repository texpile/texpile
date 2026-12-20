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
	const hang = $derived(props.hang ?? 'both');
	const shape = $derived(
		hang === 'both'
			? 'bg-surface-300-700 hover:bg-primary-500 left-1/2 h-[72px] w-[7px] -translate-x-1/2 rounded-full'
			: `h-[72px] w-[7px] ${hang === 'right' ? 'left-0' : 'right-0'}`
	);
</script>

<!-- on an open divider, a pill shown while the rule is lit or the pointer is on the rule near it: across, it stays clear of
     the scrollbar beside it. On a rail at the window's edge, a tab bulging out of it, shown anywhere in the band beside it -->
<button
	{@attach revealNear({ x: 0, y: 56 }, hang === 'both' ? undefined : { side: hang, width: 120 })}
	class="group pointer-events-auto absolute top-1/2 z-30 flex -translate-y-1/2 cursor-pointer items-center justify-center text-white opacity-0 transition duration-(--motion-fast) group-has-[[data-lit]:hover]/split:opacity-100 focus-visible:opacity-100 data-near:opacity-100 {shape}"
	onmousedown={(e) => e.preventDefault()}
	onclick={props.onclick}
	use:tip={props.label}
	aria-label={props.label}
>
	{#if hang === 'both'}
		<span
			class="bg-surface-500-600 group-hover:bg-primary-500 pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-full transition-colors"
		></span>
	{:else}
		<svg
			class="fill-surface-400-600 group-hover:fill-primary-500 pointer-events-none absolute inset-0 size-full transition-colors"
			class:-scale-x-100={hang === 'left'}
			viewBox="0 0 12 96"
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			<path d="M0 0C0 18 12 16 12 34V62C12 80 0 78 0 96Z" />
		</svg>
	{/if}
	<Icon class="relative {hang === 'both' ? 'size-3.5' : 'size-3'} shrink-0" />
</button>
