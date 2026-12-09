<script lang="ts">
	import type { PackageTable } from '$lib/languages/latex/parser/signatures/packageTable';
	import { argumentEndOf, preambleFields, spanOf, type PreambleSpan } from '$lib/languages/latex/visual/core/title/preambleFields';
	import { documentTable } from '$lib/languages/latex/visual/core/title/documentTable.svelte';
	import { titleFieldSuggestions } from '$lib/languages/latex/visual/core/title/titleSuggestions';
	import { activeSuggestions, titleSuggestions } from '$lib/comments/activeSuggestions.svelte';
	import PreambleTitleField from './PreambleTitleField.svelte';

	type Props = { preamble?: string; table?: PackageTable; onEdit?: (span: PreambleSpan, inner: string) => void };
	const props: Props = $props();

	const preamble = $derived(props.preamble ?? '');
	const fields = $derived(preambleFields(preamble, props.table ?? documentTable.current));
	const suggested = $derived(
		fields.map((field) => titleFieldSuggestions(activeSuggestions.current, preamble.slice(field.from, field.to), field.from))
	);

	$effect(() => {
		titleSuggestions.current = new Set(suggested.flatMap((s) => s?.ids ?? []));
		return () => (titleSuggestions.current = new Set());
	});
</script>

{#each fields as field, i (field.from)}
	<PreambleTitleField
		command={preamble.slice(field.from, field.to)}
		text={preamble.slice(field.bodyFrom, field.bodyTo)}
		span={spanOf(preamble, field)}
		caret={argumentEndOf(preamble, field)}
		onEdit={(span, text) => props.onEdit?.(span, text)}
		suggested={suggested[i]}
	/>
{/each}
