<script lang="ts">
	import { Plus, Search } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';

	let { query = $bindable(''), onNew }: { query?: string; onNew: () => void } = $props();
</script>

<div class="bg-surface-50-950 sticky top-0 z-10 mb-2 flex gap-2 pb-2">
	<label class="relative min-w-0 flex-1">
		<Search class="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
		<input class="input w-full pl-9" type="search" spellcheck="false" placeholder={m.bib_search_placeholder()} bind:value={query} />
	</label>
	<button type="button" class="btn preset-tonal shrink-0 px-3" aria-label={m.bib_new_button()} use:tip={m.bib_new_button()} onclick={onNew}>
		<Plus class="size-4" />
	</button>
</div>
