<script lang="ts">
	import { Palette } from '@lucide/svelte';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import type { GalleryTheme } from '$lib/customThemes/customThemes.svelte';
	import { m } from '$lib/paraglide/messages';
	import ThemeShotSteps from './ThemeShotSteps.svelte';
	import ThemeShotZoom from './ThemeShotZoom.svelte';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, label, shots } = $derived(props.theme);
	let shown = $state(1);
	let zoomed = $state(false);
	const shot = $derived(themeGallery.shots.get(`${name}/${shown}`));

	function step(by: number): void {
		shown = ((shown - 1 + by + shots) % shots) + 1;
		void themeGallery.fetchShot(name, shown);
	}

	function zoom(): void {
		zoomed = true;
		for (let n = 1; n <= shots; n++) void themeGallery.fetchShot(name, n);
	}
</script>

<span class="group bg-surface-100-900 border-surface-200-800 relative block aspect-[16/10] w-full overflow-hidden border-b">
	{#if shot}
		<button type="button" class="block h-full w-full cursor-zoom-in" aria-label={m.theme_gallery_zoom_shot()} onclick={zoom}>
			<img src={shot} alt="" class="h-full w-full object-cover object-top" />
		</button>
	{:else}
		<span class="text-faint flex h-full items-center justify-center"><Palette class="size-8" /></span>
	{/if}
	{#if shots > 1}
		<ThemeShotSteps count={shots} {shown} onStep={step} />
	{/if}
</span>

{#if zoomed}
	<ThemeShotZoom {label} url={shot} count={shots} {shown} onStep={step} onClose={() => (zoomed = false)} />
{/if}
