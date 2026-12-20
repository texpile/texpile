<script lang="ts">
	import { Plus, Search } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';

	let { query = $bindable(''), canAdd = true, onNew }: { query?: string; canAdd?: boolean; onNew: () => void } = $props();
</script>

<div class="mb-2 flex shrink-0 gap-2">
	<label class="relative min-w-0 flex-1">
		<Search class="text-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
		<input class="input w-full pl-9" type="search" spellcheck="false" placeholder={m.bib_search_placeholder()} bind:value={query} />
	</label>
	{#if canAdd}
		<button type="button" class="btn preset-filled-primary-500 shrink-0 px-3" onclick={onNew}>
			<Plus class="size-4" /><span class="cap-center">{m.bib_new_button()}</span>
		</button>
	{/if}
</div>
