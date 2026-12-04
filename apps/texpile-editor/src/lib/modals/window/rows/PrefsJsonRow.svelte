<script lang="ts">
	import type { PrefsRowId } from '../search/prefsRows';
	import PrefsRow from './PrefsRow.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		id: PrefsRowId;
		value: string;
		placeholder: string;
		valid: boolean;
		onChange: (value: string) => void;
	};
	const props: Props = $props();
</script>

<PrefsRow id={props.id}>
	{#snippet children(def)}
		<textarea
			class="textarea w-64 resize-y font-mono text-xs"
			rows="3"
			spellcheck="false"
			aria-label={def.label()}
			placeholder={props.placeholder}
			value={props.value}
			onchange={(e) => props.onChange(e.currentTarget.value.trim())}></textarea>
	{/snippet}
	{#snippet below()}
		{#if !props.valid}
			<p class="text-warning-ink mt-1 text-xs">{m.prefs_json_ignored()}</p>
		{/if}
	{/snippet}
</PrefsRow>
