<script lang="ts">
	import { Search } from '@lucide/svelte';

	type Props = { query: string; label: string; onEnter: () => void };
	let { query = $bindable(), label, onEnter }: Props = $props();
</script>

<label class="relative mb-2 block">
	<Search class="text-muted pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
	<input
		class="input w-full pl-8 text-sm"
		placeholder={label}
		aria-label={label}
		autocomplete="off"
		spellcheck="false"
		bind:value={query}
		{@attach (input) => input.focus()}
		onkeydown={(e) => e.key === 'Enter' && onEnter()}
	/>
</label>
