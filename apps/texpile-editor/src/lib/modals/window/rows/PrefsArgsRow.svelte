<script lang="ts">
	import type { PrefsRowId } from '../search/prefsRows';
	import PrefsRow from './PrefsRow.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		id: PrefsRowId;
		value: string;
		placeholder: string;
		onChange: (value: string) => void;
		/** words the program never sees */
		ignored?: string[];
	};
	const props: Props = $props();
</script>

<PrefsRow id={props.id}>
	{#snippet children(def)}
		<input
			class="input w-64 font-mono text-xs"
			spellcheck="false"
			aria-label={def.label()}
			placeholder={props.placeholder}
			value={props.value}
			onchange={(e) => props.onChange(e.currentTarget.value.trim())}
		/>
	{/snippet}
	{#snippet below()}
		{#if props.ignored?.length}
			<p class="text-warning-ink mt-1 text-xs">{m.prefs_formatter_args_ignored({ words: props.ignored.join(' ') })}</p>
		{/if}
	{/snippet}
</PrefsRow>
