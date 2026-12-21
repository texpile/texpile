<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { m } from '$lib/paraglide/messages';
	import type { GalleryTheme } from './galleryThemes';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, label, shots } = $derived(props.theme);
	let shown = $state(0);

	function step(by: number): void {
		shown = (shown + by + shots) % shots;
	}
</script>

<div class="group border-surface-200 relative aspect-[16/10] w-full overflow-hidden border-b">
	<img
		src="/themes/shots/{name}/{shown + 1}.png"
		alt={m.themes_shot_alt({ label })}
		loading="lazy"
		class="h-full w-full object-cover object-top"
	/>
	{#if shots > 1}
		<button
			type="button"
			aria-label={m.themes_previous_shot()}
			class="btn-icon preset-filled-surface-50-950 absolute top-1/2 left-2 z-10 size-8 -translate-y-1/2 rounded-full opacity-0 shadow transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
			onclick={() => step(-1)}><ChevronLeft class="size-4" /></button
		>
		<button
			type="button"
			aria-label={m.themes_next_shot()}
			class="btn-icon preset-filled-surface-50-950 absolute top-1/2 right-2 z-10 size-8 -translate-y-1/2 rounded-full opacity-0 shadow transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
			onclick={() => step(1)}><ChevronRight class="size-4" /></button
		>
		<div class="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
			{#each { length: shots }, i (i)}
				<span class="size-1.5 rounded-full ring-1 ring-black/25 {i === shown ? 'bg-white' : 'bg-white/45'}"></span>
			{/each}
		</div>
	{/if}
</div>
