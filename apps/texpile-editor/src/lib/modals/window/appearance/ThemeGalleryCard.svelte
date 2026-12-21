<script lang="ts">
	import { Check, Loader2 } from '@lucide/svelte';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import type { GalleryTheme } from '$lib/customThemes/customThemes.svelte';
	import { m } from '$lib/paraglide/messages';
	import ThemeGalleryShots from './ThemeGalleryShots.svelte';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, label, author, description, state } = $derived(props.theme);
	const busy = $derived(themeGallery.busy === name);
	const locked = $derived(themeGallery.busy !== null);
	const focused = $derived(themeGallery.focus === name);
</script>

<div
	class="border-surface-200-800 rounded-container flex flex-col overflow-hidden border"
	class:bg-primary-tint={focused}
	{@attach (node) => {
		if (focused) node.scrollIntoView({ block: 'nearest' });
	}}
>
	<ThemeGalleryShots theme={props.theme} />
	<div class="flex min-w-0 flex-1 flex-col gap-0.5 p-2.5">
		<span class="truncate text-sm font-medium">{label}</span>
		<span class="text-muted line-clamp-2 text-xs">{description}</span>
		<span class="text-faint truncate text-xs">{m.gallery_by({ authors: author })}</span>
		{#if state === 'edited'}
			<span class="text-warning-ink mt-1 text-xs">{m.theme_gallery_edited()}</span>
		{/if}
		<div class="mt-2 flex items-center gap-2">
			{#if state === 'taken'}
				<span class="text-muted text-xs">{m.theme_gallery_taken()}</span>
			{:else if state === 'new'}
				<button class="btn btn-sm preset-filled-primary-500" disabled={locked} onclick={() => void themeGallery.install(name)}>
					{#if busy}<Loader2 class="size-4 animate-spin" />{/if}
					<span class="cap-center">{m.theme_gallery_install()}</span>
				</button>
			{:else}
				{#if state === 'changed' || state === 'edited'}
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
