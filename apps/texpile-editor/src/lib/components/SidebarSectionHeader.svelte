<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';
	import type { Snippet } from 'svelte';

	type Props = { title: string; open: boolean; onToggle: () => void; actions?: Snippet };
	const props: Props = $props();
	const { title, open, onToggle, actions } = $derived(props);
</script>

<div class="flex h-7 shrink-0 items-center gap-1 pr-1.5">
	<button
		type="button"
		class="text-faint flex h-full min-w-0 flex-1 items-center gap-0.5 pl-1 text-left text-xs font-semibold tracking-wide uppercase"
		aria-expanded={open}
		onclick={onToggle}
	>
		<ChevronRight
			class="size-3.5 shrink-0 transition-transform duration-(--motion-normal) ease-(--motion-ease) {open ? 'rotate-90' : ''}"
		/>
		<span class="cap-center truncate">{title}</span>
	</button>
	{#if open && actions}{@render actions()}{/if}
</div>
