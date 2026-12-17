<script lang="ts">
	// the top of a citation editor: which works are cited, a picker to cite another one instead and one to cite more
	import { X } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { referenceStore } from '$lib/stores/editorStore';
	import { bibDisplayText, bibAuthorShort } from '$lib/languages/bib/biblatex';
	import { citationReferenceLabel } from './citationReferenceLabel';
	import { m } from '$lib/paraglide/messages';
	import CitationAddWork from './CitationAddWork.svelte';

	let {
		citeKey,
		keys,
		onChangeKey,
		onChangeKeys
	}: {
		/** the key as the citation holds it */
		citeKey: string;
		/** every key it cites */
		keys: string[];
		onChangeKey?: (key: string) => void;
		/** where one citation holds several works */
		onChangeKeys?: (keys: string[]) => void;
	} = $props();

	const reference = $derived(referenceStore.current?.find((ref) => ref.key === citeKey));
</script>

<div class="border-surface-300-700 mb-4 border-b pb-3">
	{#if keys.length > 1}
		<!-- a multi-key cite: swapping through the single-key select would silently collapse it
		     to one key, so each work is listed with its own remove -->
		<span class="text-surface-900-100 text-sm font-medium">{m.citation_reference_label()}</span>
		{#each keys as k, i (i)}
			{@const ref = referenceStore.current?.find((r) => r.key === k)}
			<div class="mt-1.5 flex items-center gap-2 text-sm">
				<span class="min-w-0 flex-1 truncate">
					{#if ref}
						<span class="text-surface-900-100">{citationReferenceLabel(ref)}</span>
					{:else}
						<span class="text-surface-900-100 font-mono">{k}</span>
						<span class="text-muted">{m.citation_key_missing()}</span>
					{/if}
				</span>
				{#if onChangeKeys}
					<button
						type="button"
						class="btn-icon btn-icon-sm hover:preset-tonal shrink-0"
						aria-label={m.citation_remove_work()}
						use:tip={m.citation_remove_work()}
						onclick={() => onChangeKeys(keys.filter((other) => other !== k))}><X class="size-4" /></button
					>
				{/if}
			</div>
		{/each}
	{:else if onChangeKey && referenceStore.current?.length}
		<span class="text-surface-900-100 text-sm font-medium">{m.citation_reference_label()}</span>
		<select
			class="select mt-1.5 w-full text-sm"
			value={citeKey}
			onchange={(e) => onChangeKey?.((e.currentTarget as HTMLSelectElement).value)}
		>
			{#if !reference}<option value={citeKey}>{m.citation_ref_not_found({ key: citeKey })}</option>{/if}
			{#each referenceStore.current as ref (ref.key)}
				<option value={ref.key} title={ref.title || ref.key}>{citationReferenceLabel(ref)}</option>
			{/each}
		</select>
	{:else}
		<div class="text-surface-900-100 text-base font-semibold">{bibAuthorShort(reference?.author) || m.citation_unknown_author()}</div>
		<div class="text-muted text-sm">
			{reference?.year || m.citation_year_na()}
			{#if reference?.title}<span class="mt-1 block text-xs italic">{bibDisplayText(reference.title)}</span>{/if}
		</div>
	{/if}
	{#if onChangeKeys}
		<CitationAddWork {keys} onAdd={(key) => onChangeKeys([...keys, key])} />
	{/if}
</div>
