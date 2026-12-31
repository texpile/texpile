<script lang="ts">
	import type { Component } from 'svelte';
	import { FileText, Folder, PencilLine } from '@lucide/svelte';
	import { onePane, type PaneName } from '$lib/workspace/onePane.svelte';
	import { m } from '$lib/paraglide/messages';

	const PANES: { pane: PaneName; icon: Component<{ class?: string }>; label: () => string }[] = [
		{ pane: 'files', icon: Folder, label: m.pane_switch_files },
		{ pane: 'editor', icon: PencilLine, label: m.pane_switch_editor },
		{ pane: 'pdf', icon: FileText, label: m.pane_switch_pdf }
	];
</script>

<nav class="pane-switch-bar border-surface-200-800 bg-surface-100-900 relative z-20 flex shrink-0 justify-center gap-2 border-t px-2 pt-1">
	{#each PANES as { pane, icon: Icon, label } (pane)}
		{@const on = onePane.shown === pane}
		<button
			type="button"
			class="rounded-base flex h-12 max-w-44 flex-1 flex-col items-center justify-center gap-1 text-xs {on
				? 'preset-tonal-primary font-medium'
				: 'hover:preset-tonal'}"
			aria-current={on ? 'page' : undefined}
			onclick={() => onePane.show(pane)}
		>
			<Icon class="size-5" />
			{label()}
		</button>
	{/each}
</nav>

<style>
	/* clear of a phone's home bar */
	.pane-switch-bar {
		padding-bottom: calc(4px + env(safe-area-inset-bottom));
	}
</style>
