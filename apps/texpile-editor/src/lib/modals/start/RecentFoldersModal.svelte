<script lang="ts">
	import { tip } from '$lib/components/tooltip.svelte';
	import { Folder } from '@lucide/svelte';
	import Modal from '../Modal.svelte';
	import { keyLabel } from '$lib/keybindings/keybindings.svelte';
	import { basename } from '$lib/workspace/fileSystem';
	import { m } from '$lib/paraglide/messages';

	let {
		open = $bindable(false),
		folders,
		onPick
	}: {
		open: boolean;
		folders: string[];
		onPick: (folder: string) => void;
	} = $props();

	function pick(folder: string) {
		open = false;
		onPick(folder);
	}
</script>

<Modal bind:open title={m.start_recent_title()} icon={Folder}>
	{#each folders as folder, i (folder)}
		<button
			class="hover:preset-tonal group rounded-base flex w-full min-w-0 items-center gap-3 px-2 py-1.5 text-left text-sm"
			onclick={() => pick(folder)}
			use:tip={folder}
		>
			<Folder class="text-muted size-4 shrink-0" />
			<span class="flex min-w-0 flex-1 items-baseline gap-2">
				<span class="max-w-[45%] shrink-0 truncate group-hover:underline">{basename(folder)}</span>
				<span class="text-faint min-w-0 truncate text-xs">{folder}</span>
			</span>
			{#if i < 9}<span class="text-faint shrink-0 text-xs">{keyLabel(`start.openRecent${i + 1}`)}</span>{/if}
		</button>
	{/each}
</Modal>
