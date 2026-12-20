<script lang="ts">
	import { Loader2, Palette, WifiOff } from '@lucide/svelte';
	import Modal from '../../Modal.svelte';
	import ThemeGalleryCard from './ThemeGalleryCard.svelte';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import { m } from '$lib/paraglide/messages';

	const status = $derived(themeGallery.status);
</script>

{#if themeGallery.open}
	<Modal
		title={m.theme_gallery_title()}
		icon={Palette}
		z="z-1400"
		onClose={() => themeGallery.hide()}
		card="flex h-[80vh] max-h-full max-w-3xl flex-col p-5"
	>
		<p class="text-muted text-xs">
			{m.theme_gallery_note()}
			<a class="anchor" href="https://github.com/texpile/themes" target="_blank" rel="noopener noreferrer">{m.theme_gallery_add_yours()}</a>
		</p>
		{#if themeGallery.failed}
			<p class="text-error-ink mt-2 text-xs">{m.theme_gallery_action_failed({ error: themeGallery.failed.error })}</p>
		{/if}
		<div class="mt-3 min-h-0 flex-1 overflow-y-auto" aria-live="polite">
			{#if status.kind === 'error'}
				<div class="text-muted mx-auto mt-12 flex max-w-sm flex-col items-center gap-3 text-center">
					<WifiOff class="size-8" />
					<p class="text-sm">
						{status.reason === 'offline' ? m.theme_gallery_offline() : m.theme_gallery_failed({ error: status.error ?? '' })}
					</p>
					<button class="btn btn-sm preset-outlined-surface-200-800 hover:preset-tonal" onclick={() => void themeGallery.load()}>
						{m.gallery_retry()}
					</button>
				</div>
			{:else if status.kind === 'ready'}
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					{#each status.themes as t (t.name)}
						<ThemeGalleryCard theme={t} />
					{/each}
				</div>
			{:else}
				<p class="text-muted mt-12 flex items-center justify-center gap-2 text-sm">
					<Loader2 class="size-4 animate-spin" />
					<span class="cap-center">{m.theme_gallery_loading()}</span>
				</p>
			{/if}
		</div>
	</Modal>
{/if}
