<script lang="ts">
	import { Check, ChevronDown } from '@lucide/svelte';
	import { Menu, Portal } from '@skeletonlabs/skeleton-svelte';
	import type { BlockAction } from '$lib/editor/canvas';
	import { menuContentClass, menuItemClass } from '$lib/menus/menuStyles';

	type BlockBarMenuProps = { action: BlockAction; onpick: (value: string) => void };
	const props: BlockBarMenuProps = $props();
</script>

<Menu positioning={{ placement: 'bottom-start', offset: { mainAxis: 4 } }} onSelect={(d) => props.onpick(d.value)}>
	<Menu.Trigger>
		{#snippet element(attributes)}
			<button {...attributes} type="button" class="btn btn-sm gap-1 px-2" onmousedown={(e) => e.preventDefault()}>
				<props.action.icon class="size-4" {...props.action.iconProps} />
				<span class="cap-center">{props.action.label}</span>
				<ChevronDown class="text-muted size-3.5" />
			</button>
		{/snippet}
	</Menu.Trigger>
	<Portal>
		<Menu.Positioner>
			<Menu.Content class={menuContentClass}>
				{#each props.action.menu ?? [] as choice (choice.value)}
					<Menu.Item value={choice.value} class={menuItemClass}>
						<choice.icon class="size-4 shrink-0 {choice.checked ? 'text-primary-ink' : 'text-muted'}" {...choice.iconProps} />
						<Menu.ItemText class="flex-1">{choice.label}</Menu.ItemText>
						<Check class="size-4 shrink-0 {choice.checked ? '' : 'invisible'}" />
					</Menu.Item>
				{/each}
			</Menu.Content>
		</Menu.Positioner>
	</Portal>
</Menu>
