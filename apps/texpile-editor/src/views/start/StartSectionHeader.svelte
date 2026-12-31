<script lang="ts">
	import { ChevronRight } from '@lucide/svelte';

	/** `open` and `onToggle`: a section that folds */
	type Props = { title: string; open?: boolean; onToggle?: () => void };
	const props: Props = $props();
	const titleClass = 'text-muted shrink-0 text-xs font-semibold tracking-wider uppercase';
</script>

<div class="mb-1 flex items-center gap-3">
	{#if props.onToggle}
		<button class="flex shrink-0 items-center gap-1 hover:underline" onclick={props.onToggle} aria-expanded={props.open}>
			<span class={titleClass}>{props.title}</span>
			<ChevronRight class="text-muted size-4 shrink-0 transition-transform duration-(--motion-fast) {props.open ? 'rotate-90' : ''}" />
		</button>
	{:else}
		<span class={titleClass}>{props.title}</span>
	{/if}
	<span class="border-surface-200-800 h-px flex-1 border-t"></span>
</div>
