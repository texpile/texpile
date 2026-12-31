<script lang="ts">
	import { Folder } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { keyLabel } from '$lib/keybindings/keybindings.svelte';
	import RecentFoldersModal from '$lib/modals/start/RecentFoldersModal.svelte';
	import { layout, updateLayout } from '$lib/storage/layout';
	import { basename } from '$lib/workspace/fileSystem';
	import { m } from '$lib/paraglide/messages';
	import FoldingRows from './FoldingRows.svelte';
	import type { StartFit } from './startFit.svelte';
	import { MOST } from './startRoom';
	import StartFoldSection from './StartFoldSection.svelte';
	import { startMoreClass, startRowClass } from '$lib/modals/start/startRowClass';

	type Props = { folders: string[]; fit: StartFit; disabled: boolean; onOpen: (folder: string) => void };
	const props: Props = $props();
	const { folders, fit, disabled, onOpen } = $derived(props);
	const open = $derived(layout.current.recentFoldersOpen);
	const shown = $derived(fit.shown.recents);
	let allOpen = $state(false);
</script>

<StartFoldSection
	list="recents"
	title={m.start_recent_title()}
	{open}
	onToggle={() => void fit.fold(() => updateLayout({ recentFoldersOpen: !open }))}
>
	<FoldingRows height={Math.min(shown, folders.length) * fit.row}>
		{#each folders.slice(0, MOST.recents) as folder, i (folder)}
			<button
				class="{startRowClass} group min-w-0"
				data-start-row
				onclick={() => onOpen(folder)}
				{disabled}
				inert={i >= shown}
				use:tip={folder}
			>
				<Folder class="text-muted size-4 shrink-0" />
				<!-- the name and the smaller path share a baseline, or the path rides low -->
				<span class="flex min-w-0 flex-1 items-baseline gap-2">
					<span class="max-w-[45%] shrink-0 truncate group-hover:underline">{basename(folder)}</span>
					<span class="text-faint min-w-0 truncate text-xs">{folder}</span>
				</span>
				<span class="text-faint ml-auto shrink-0 pl-4 text-xs">{keyLabel(`start.openRecent${i + 1}`)}</span>
			</button>
		{/each}
	</FoldingRows>
	<FoldingRows height={folders.length > shown ? fit.more : 0}>
		<button class={startMoreClass} data-start-more onclick={() => (allOpen = true)}>{m.start_recent_more()}</button>
	</FoldingRows>
</StartFoldSection>

<RecentFoldersModal bind:open={allOpen} {folders} onPick={onOpen} />
