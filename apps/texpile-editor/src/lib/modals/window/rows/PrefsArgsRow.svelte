<script lang="ts">
	import type { PrefsRowId } from '../search/prefsRows';
	import PrefsRow from './PrefsRow.svelte';

	type Props = {
		id: PrefsRowId;
		value: string;
		placeholder: string;
		onChange: (value: string) => void;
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
</PrefsRow>
