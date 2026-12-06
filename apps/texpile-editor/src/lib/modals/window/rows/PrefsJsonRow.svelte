<script lang="ts">
	import type { PrefsRowId } from '../search/prefsRows';
	import PrefsRow from './PrefsRow.svelte';
	import CodeMirrorLatex from '$lib/components/CodeMirrorLatex.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		id: PrefsRowId;
		value: string;
		placeholder: string;
		valid: boolean;
		onChange: (value: string) => void;
	};
	const props: Props = $props();

	let typed = $derived(props.value);
</script>

<PrefsRow id={props.id}>
	{#snippet children(def)}
		<!-- saved on leaving the field, because each saved change restarts the server -->
		<div
			class="textarea h-32 w-64 overflow-hidden p-0 font-mono text-xs"
			onfocusout={() => {
				if (typed.trim() !== props.value) props.onChange(typed.trim());
			}}
		>
			<CodeMirrorLatex
				value={props.value}
				language="json"
				label={def.label()}
				placeholder={props.placeholder}
				onValueChange={(v) => (typed = v)}
			/>
		</div>
	{/snippet}
	{#snippet below()}
		{#if !props.valid}
			<p class="text-warning-ink mt-1 text-xs">{m.prefs_json_ignored()}</p>
		{/if}
	{/snippet}
</PrefsRow>
