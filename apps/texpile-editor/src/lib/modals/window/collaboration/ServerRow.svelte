<script lang="ts">
	import type { Component, Snippet } from 'svelte';

	type Props = { icon: Component<{ class?: string }>; name: string; detail: string; problem?: string; children: Snippet };
	const props: Props = $props();
	const Icon = $derived(props.icon);
</script>

<div class="flex items-center gap-3 px-3 py-2.5" data-project-server={props.name}>
	<Icon class="text-muted size-4 shrink-0" />
	<div class="min-w-0 flex-1">
		<div class="truncate text-sm">{props.name}</div>
		<p class="text-muted truncate text-xs">{props.detail}</p>
		{#if props.problem}<p class="text-error-ink mt-0.5 text-xs">{props.problem}</p>{/if}
	</div>
	{@render props.children()}
</div>
