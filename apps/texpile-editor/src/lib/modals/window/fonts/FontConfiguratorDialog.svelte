<script lang="ts">
	import { Type, X } from '@lucide/svelte';
	import Modal from '../../Modal.svelte';
	import FontControls from './FontControls.svelte';
	import SourceFontSample from './samples/SourceFontSample.svelte';
	import VisualFontSample from './samples/VisualFontSample.svelte';
	import { fontConfigurator } from './fontConfigurator.svelte';
	import type { FontArea } from '$lib/fonts/fontSettings';
	import { m } from '$lib/paraglide/messages';

	let area = $state<FontArea>('text');
</script>

<Modal
	bind:open={fontConfigurator.open}
	label={m.fonts_title()}
	z="z-1400"
	card="flex h-[40rem] max-h-full max-w-[64rem] flex-col overflow-clip p-0"
>
	<header class="border-surface-200-800 flex shrink-0 items-center justify-between border-b px-4 py-3">
		<h2 class="flex items-center gap-2 text-base font-semibold">
			<Type class="text-primary-ink size-5" />
			<span class="cap-center">{m.fonts_title()}</span>
		</h2>
		<button class="btn-icon btn-icon-xs hover:preset-tonal" aria-label={m.modal_close_aria()} onclick={() => fontConfigurator.hide()}>
			<X class="size-4" />
		</button>
	</header>
	<div class="grid min-h-0 flex-1 grid-cols-[20rem_1fr]">
		<FontControls {area} onArea={(next) => (area = next)} />
		<section class="flex min-h-0 min-w-0 flex-col">
			{#if area === 'text'}<VisualFontSample />
			{:else if area === 'source'}<SourceFontSample />
			{:else}
				{#await import('./samples/TerminalFontSample.svelte') then { default: TerminalFontSample }}<TerminalFontSample />{/await}
			{/if}
		</section>
	</div>
</Modal>
