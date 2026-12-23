<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = { label: string; children: Snippet };
	const props: Props = $props();
</script>

<div class="grid min-h-8 grid-cols-[minmax(0,1fr)_10.5rem] items-center gap-2">
	<span class="text-sm">{props.label}</span>
	<div class="flex min-w-0 justify-end">{@render props.children()}</div>
</div>
