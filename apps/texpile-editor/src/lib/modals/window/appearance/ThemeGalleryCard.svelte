<script lang="ts">
	import { Check, Loader2, Palette } from '@lucide/svelte';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import type { GalleryTheme } from '$lib/customThemes/customThemes.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, label, author, description, state } = $derived(props.theme);
	const shot = $derived(themeGallery.shots.get(name));
	const busy = $derived(themeGallery.busy === name);
	const locked = $derived(themeGallery.busy !== null);
</script>

<div class="border-surface-200-800 rounded-container flex flex-col overflow-hidden border">
	<span class="bg-surface-100-900 border-surface-200-800 block aspect-[16/10] w-full overflow-hidden border-b">
		{#if shot}
			<img src={shot} alt="" class="h-full w-full object-cover object-top" />
		{:else}
			<span class="text-faint flex h-full items-center justify-center"><Palette class="size-8" /></span>
		{/if}
	</span>
	<div class="flex min-w-0 flex-1 flex-col gap-0.5 p-2.5">
		<span class="truncate text-sm font-medium">{label}</span>
		<span class="text-muted line-clamp-2 text-xs">{description}</span>
		<span class="text-faint truncate text-xs">{m.gallery_by({ authors: author })}</span>
		<div class="mt-2 flex items-center gap-2">
			{#if state === 'new'}
				<button class="btn btn-sm preset-filled-primary-500" disabled={locked} onclick={() => void themeGallery.install(name)}>
					{#if busy}<Loader2 class="size-4 animate-spin" />{/if}
					<span class="cap-center">{m.theme_gallery_install()}</span>
				</button>
			{:else}
				{#if state === 'changed'}
					<button class="btn btn-sm preset-filled-primary-500" disabled={locked} onclick={() => void themeGallery.install(name)}>
						{#if busy}<Loader2 class="size-4 animate-spin" />{/if}
						<span class="cap-center">{m.theme_gallery_update()}</span>
					</button>
				{:else}
					<span class="text-muted flex items-center gap-1 text-xs"
						><Check class="size-3.5" /><span class="cap-center">{m.theme_gallery_installed()}</span></span
					>
				{/if}
				<button class="btn btn-sm preset-tonal ml-auto" disabled={locked} onclick={() => void themeGallery.remove(name)}>
					<span class="cap-center">{m.theme_gallery_remove()}</span>
				</button>
			{/if}
		</div>
	</div>
</div>
