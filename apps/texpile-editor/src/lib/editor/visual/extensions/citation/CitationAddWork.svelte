<script lang="ts">
	import { referenceStore } from '$lib/stores/editorStore';
	import { m } from '$lib/paraglide/messages';
	import { citationReferenceLabel } from './citationReferenceLabel';

	type CitationAddWorkProps = { keys: string[]; onAdd: (key: string) => void };

	const props: CitationAddWorkProps = $props();
	const others = $derived((referenceStore.current ?? []).filter((ref) => !props.keys.includes(ref.key)));
</script>

<!-- remade after each pick, so it shows its prompt again -->
{#key props.keys.join(',')}
	{#if others.length}
		<select class="select mt-1.5 w-full text-sm" bind:value={() => '', (key) => key && props.onAdd(key)}>
			<option value="" disabled>{m.citation_add_work()}</option>
			{#each others as ref (ref.key)}
				<option value={ref.key} title={ref.title || ref.key}>{citationReferenceLabel(ref)}</option>
			{/each}
		</select>
	{/if}
{/key}
