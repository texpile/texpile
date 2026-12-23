<script lang="ts">
	import { Popover, Portal } from '@skeletonlabs/skeleton-svelte';
	import { ChevronDown } from '@lucide/svelte';
	import { nativeBridge } from '$lib/workspace/fileSystem';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		label: string;
		/** '' for the default */
		chosen: string;
		defaultLabel: string;
		/** a second choice above the families, such as another area's font */
		follow?: { value: string; label: string };
		fontValue: (family: string) => string;
		onPick: (family: string) => void;
	};
	const { label, chosen, defaultLabel, follow, fontValue, onPick }: Props = $props();

	const followed = $derived(follow?.value === chosen);
	const chosenLabel = $derived(followed ? follow?.label : chosen || defaultLabel);

	let open = $state(false);
	let query = $state('');
	let fonts = $state<string[] | null>(null);

	const shown = $derived((fonts ?? []).filter((f) => f.toLowerCase().includes(query.trim().toLowerCase())));

	function onOpenChange(e: { open: boolean }) {
		open = e.open;
		if (!e.open) return;
		query = '';
		void nativeBridge()
			?.installedFonts?.()
			.then((list) => (fonts = list))
			.catch(() => (fonts = []));
	}

	function pick(family: string) {
		open = false;
		onPick(family);
	}
</script>

<Popover {open} {onOpenChange} positioning={{ placement: 'bottom-end' }}>
	<Popover.Trigger class="w-full">
		{#snippet element(attributes)}
			<button
				{...attributes}
				type="button"
				class="btn preset-tonal h-8 w-full justify-between px-2.5 text-sm"
				aria-label="{label}: {chosenLabel}"
				style:font-family={chosen && !followed ? fontValue(chosen) : undefined}
			>
				<span class="cap-center truncate">{chosenLabel}</span>
				<ChevronDown class="size-4 shrink-0" />
			</button>
		{/snippet}
	</Popover.Trigger>
	<Portal>
		<Popover.Positioner class="z-context-menu">
			<Popover.Content class="card bg-surface-50-950 border-surface-300-700 w-72 border p-2 shadow-lg">
				<input class="input mb-2 text-sm" type="search" placeholder={m.prefs_text_font_search()} bind:value={query} />
				<div class="max-h-64 overflow-y-auto">
					<button type="button" class="hover:preset-tonal rounded-base w-full px-2 py-1.5 text-left text-sm" onclick={() => pick('')}>
						{defaultLabel}
					</button>
					{#if follow}
						<button
							type="button"
							class="hover:preset-tonal rounded-base w-full px-2 py-1.5 text-left text-sm"
							class:preset-tonal-primary={followed}
							onclick={() => pick(follow.value)}
						>
							{follow.label}
						</button>
					{/if}
					{#each shown as family (family)}
						<button
							type="button"
							class="hover:preset-tonal rounded-base w-full truncate px-2 py-1.5 text-left text-sm"
							class:preset-tonal-primary={family === chosen}
							style:font-family={fontValue(family)}
							onclick={() => pick(family)}
						>
							{family}
						</button>
					{/each}
					{#if fonts === null}
						<p class="text-muted px-2 py-1.5 text-sm">{m.prefs_text_font_loading()}</p>
					{:else if shown.length === 0}
						<p class="text-muted px-2 py-1.5 text-sm">{m.prefs_text_font_none()}</p>
					{/if}
				</div>
			</Popover.Content>
		</Popover.Positioner>
	</Portal>
</Popover>
