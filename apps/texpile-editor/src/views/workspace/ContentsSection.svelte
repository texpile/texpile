<script lang="ts">
	import SidebarSectionHeader from '$lib/components/SidebarSectionHeader.svelte';
	import { foldSection, keepForFold } from '$lib/components/fold/sectionFold';
	import TableOfContents from './TableOfContents.svelte';
	import { layout, updateLayout } from '$lib/storage/layout';
	import type { TocList } from '$lib/editor/visual/extensions/tableofcontents/tocStore';
	import { m } from '$lib/paraglide/messages';

	type Props = { list: TocList; fraction: number; onOpenFile: (file: string, line: number) => void };
	const props: Props = $props();
	const { list, fraction, onOpenFile } = $derived(props);
	const open = $derived(layout.current.contentsOpen);
	let section = $state<HTMLDivElement>();
</script>

<!-- whole pixels keep rows on the grid -->
<div
	bind:this={section}
	class="border-surface-200-800 flex min-h-0 flex-col border-t"
	style={open ? `flex: 0 1 round(${fraction * 100}%, 1px)` : undefined}
>
	<SidebarSectionHeader
		title={m.toc_heading()}
		{open}
		onToggle={() => foldSection(section, !open, () => updateLayout({ contentsOpen: !open }))}
	/>
	{#if open}
		<div class="scroll-inset-r min-h-0 flex-1 overflow-y-auto px-2 pb-2 in-data-folding:overflow-hidden" out:keepForFold>
			<TableOfContents {list} {onOpenFile} />
		</div>
	{/if}
</div>
