<script lang="ts">
	import { ChevronLeft, ChevronRight, Palette } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import type { GalleryTheme } from '$lib/customThemes/customThemes.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, shots } = $derived(props.theme);
	let shown = $state(1);
	const shot = $derived(themeGallery.shots.get(`${name}/${shown}`));

	function step(by: number): void {
		shown = ((shown - 1 + by + shots) % shots) + 1;
		void themeGallery.fetchShot(name, shown);
	}
</script>

<span class="group bg-surface-100-900 border-surface-200-800 relative block aspect-[16/10] w-full overflow-hidden border-b">
	{#if shot}
		<img src={shot} alt="" class="h-full w-full object-cover object-top" />
	{:else}
		<span class="text-faint flex h-full items-center justify-center"><Palette class="size-8" /></span>
	{/if}
	{#if shots > 1}
		<button
			type="button"
			class="btn-icon preset-filled-surface-50-950 absolute top-1/2 left-2 size-7 -translate-y-1/2 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
			aria-label={m.theme_gallery_previous_shot()}
			use:tip={m.theme_gallery_previous_shot()}
			onclick={() => step(-1)}><ChevronLeft class="size-4" /></button
		>
		<button
			type="button"
			class="btn-icon preset-filled-surface-50-950 absolute top-1/2 right-2 size-7 -translate-y-1/2 rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
			aria-label={m.theme_gallery_next_shot()}
			use:tip={m.theme_gallery_next_shot()}
			onclick={() => step(1)}><ChevronRight class="size-4" /></button
		>
		<span class="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 gap-1">
			{#each { length: shots }, i (i)}
				<span class="size-1.5 rounded-full ring-1 ring-black/25 {i + 1 === shown ? 'bg-white' : 'bg-white/45'}"></span>
			{/each}
		</span>
	{/if}
</span>
