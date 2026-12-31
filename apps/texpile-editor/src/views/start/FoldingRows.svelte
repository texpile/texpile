<script lang="ts">
	// a block of rows as tall as the ones it shows; it moves between two heights while a section folds (startFit)
	import type { Snippet } from 'svelte';

	const props: { height: number; children: Snippet } = $props();
</script>

<div
	data-start-rows
	class="overflow-hidden in-data-folding:transition-[height] in-data-folding:duration-(--motion-normal) in-data-folding:ease-(--motion-ease)"
	style:height="{props.height}px"
	inert={!props.height}
>
	{@render props.children()}
</div>
