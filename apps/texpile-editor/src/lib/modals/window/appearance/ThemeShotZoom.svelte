<script lang="ts">
	import { Loader2 } from '@lucide/svelte';
	import Modal from '../../Modal.svelte';
	import ThemeShotSteps from './ThemeShotSteps.svelte';

	type Props = { label: string; url: string | undefined; count: number; shown: number; onStep: (by: number) => void; onClose: () => void };
	const props: Props = $props();
	const { label, url, count, shown, onStep, onClose } = $derived(props);

	function onKeydown(e: KeyboardEvent): void {
		if (count < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
		e.preventDefault();
		onStep(e.key === 'ArrowLeft' ? -1 : 1);
	}
</script>

<svelte:window onkeydown={onKeydown} />

<Modal title={label} z="z-1500" {onClose} card="flex max-h-full max-w-6xl flex-col p-4">
	<div class="bg-surface-100-900 relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded">
		{#if url}
			<img src={url} alt="" class="max-h-[78vh] w-full object-contain" />
		{:else}
			<span class="text-faint flex aspect-[16/10] w-full items-center justify-center"><Loader2 class="size-6 animate-spin" /></span>
		{/if}
		{#if count > 1}
			<ThemeShotSteps {count} {shown} {onStep} large />
		{/if}
	</div>
</Modal>
