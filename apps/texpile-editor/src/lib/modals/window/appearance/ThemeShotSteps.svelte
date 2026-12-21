<script lang="ts">
	import { ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { count: number; shown: number; onStep: (by: number) => void; large?: boolean };
	const props: Props = $props();
	const { count, shown, onStep, large = false } = $derived(props);
	const arrow = $derived(
		`btn-icon preset-filled-surface-50-950 absolute top-1/2 -translate-y-1/2 rounded-full ${large ? 'size-9' : 'size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`
	);
</script>

<button
	type="button"
	class="{arrow} {large ? 'left-3' : 'left-2'}"
	aria-label={m.theme_gallery_previous_shot()}
	use:tip={m.theme_gallery_previous_shot()}
	onclick={() => onStep(-1)}><ChevronLeft class={large ? 'size-5' : 'size-4'} /></button
>
<button
	type="button"
	class="{arrow} {large ? 'right-3' : 'right-2'}"
	aria-label={m.theme_gallery_next_shot()}
	use:tip={m.theme_gallery_next_shot()}
	onclick={() => onStep(1)}><ChevronRight class={large ? 'size-5' : 'size-4'} /></button
>
<span class="pointer-events-none absolute left-1/2 flex -translate-x-1/2 gap-1 {large ? 'bottom-3' : 'bottom-1.5'}">
	{#each { length: count }, i (i)}
		<span class="size-1.5 rounded-full ring-1 ring-black/25 {i + 1 === shown ? 'bg-white' : 'bg-white/45'}"></span>
	{/each}
</span>
