<script module lang="ts">
	import type { Component } from 'svelte';

	/** `keys`: the command whose shortcut the row shows. `menu`: what the row offers in place of `run` */
	export type StartAction = {
		icon: Component<{ class?: string }>;
		label: string;
		keys?: string;
		busy?: boolean;
		disabled?: boolean;
		run?: () => void;
		menu?: { label: string; run: () => void }[];
	};
</script>

<script lang="ts">
	import { ChevronDown, Loader2 } from '@lucide/svelte';
	import { Menu, Portal } from '@skeletonlabs/skeleton-svelte';
	import { menuContentClass, menuItemClass } from '$lib/menus/menuStyles';
	import { startRowClass } from '$lib/modals/start/startRowClass';
	import { keyLabel } from '$lib/keybindings/keybindings.svelte';

	const props: { action: StartAction } = $props();
	const { icon: Icon, label, keys, busy = false, disabled = false, run, menu } = $derived(props.action);
</script>

{#if menu}
	<Menu positioning={{ placement: 'bottom-end' }} onSelect={(d) => menu[Number(d.value)]?.run()}>
		<Menu.Trigger class={startRowClass} {disabled}>
			<Icon class="text-muted size-4 shrink-0" />
			<span>{label}</span>
			<ChevronDown class="text-faint ml-auto size-4 shrink-0" />
		</Menu.Trigger>
		<Portal>
			<Menu.Positioner>
				<Menu.Content class={menuContentClass}>
					{#each menu as item, i (item.label)}
						<Menu.Item value={String(i)} class={menuItemClass}><Menu.ItemText>{item.label}</Menu.ItemText></Menu.Item>
					{/each}
				</Menu.Content>
			</Menu.Positioner>
		</Portal>
	</Menu>
{:else}
	<button class={startRowClass} onclick={run} disabled={busy || disabled}>
		{#if busy}<Loader2 class="text-muted size-4 shrink-0 animate-spin" />{:else}<Icon class="text-muted size-4 shrink-0" />{/if}
		<span>{label}</span>
		{#if keys}<span class="text-faint ml-auto shrink-0 pl-4 text-xs">{keyLabel(keys)}</span>{/if}
	</button>
{/if}
