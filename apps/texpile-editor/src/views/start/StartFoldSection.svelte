<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { StartLists } from './startRoom';
	import StartSectionHeader from './StartSectionHeader.svelte';

	type Props = { list: keyof StartLists; title: string; open: boolean; onToggle: () => void; children: Snippet };
	const props: Props = $props();
	const { list, title, open, onToggle, children } = $derived(props);
</script>

<div class="pt-5" data-start-list={list}>
	<StartSectionHeader {title} {open} {onToggle} />
	<div
		data-start-fold
		class="grid in-data-folding:transition-[grid-template-rows] in-data-folding:duration-(--motion-normal) in-data-folding:ease-(--motion-ease) {open
			? 'grid-rows-[1fr]'
			: 'grid-rows-[0fr]'}"
		inert={!open}
	>
		<div class="min-h-0 overflow-hidden">
			<div data-start-fold-content>{@render children()}</div>
		</div>
	</div>
</div>
