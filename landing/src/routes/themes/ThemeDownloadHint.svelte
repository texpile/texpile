<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { fade } from 'svelte/transition';
	import { m } from '$lib/paraglide/messages';

	type Props = { zip: boolean; onClose: () => void };
	const props: Props = $props();
</script>

<div
	class="border-surface-200 relative mt-3 rounded-lg border bg-white py-3 pr-10 pl-4 text-sm shadow-lg"
	role="status"
	transition:fade={{ duration: 150 }}
>
	<p>
		{m.themes_download_hint()}
		{#if props.zip}{m.themes_unzip_note()}{/if}
	</p>
	<button
		type="button"
		aria-label={m.themes_close()}
		class="btn-icon hover:preset-tonal absolute top-2 right-2 size-7"
		onclick={props.onClose}><X class="size-4" /></button
	>
</div>
