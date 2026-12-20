<script lang="ts">
	// The reference rows on the manager's left: author/title/year summary, a raw badge for
	// entries that only edit as CM text, and per-row delete.
	import { tip } from '$lib/components/tooltip.svelte';
	import { AlertTriangle, Code, Trash2 } from '@lucide/svelte';
	import {
		bibAuthorShort,
		bibDisplayText,
		bibProblemText,
		fitsVisualEditor,
		sameWorkIn,
		validateEntry,
		type BibProblem,
		type BiblatexReference
	} from '$lib/languages/bib/biblatex';
	import type { CitedKeys } from '$lib/workspace/document/citedKeys';
	import { BIB_ENTRYKEY_FIELDS } from '$lib/languages/latex/knowledge/registries/bibModel';
	import { m } from '$lib/paraglide/messages';

	let {
		refs,
		query = '',
		readOnly = false,
		selectedKey,
		cited = null,
		onEdit,
		onDelete
	}: {
		refs: BiblatexReference[];
		query?: string;
		readOnly?: boolean;
		/** the key being edited, so its row stays highlighted */
		selectedKey: string | null;
		/** what the folder's documents cite, or null when that is not known */
		cited?: CitedKeys | null;
		onEdit: (ref: BiblatexReference) => void;
		onDelete: (key: string) => void;
	} = $props();

	// entries for the same paper, by a DOI or arXiv number they share
	const twins = $derived(sameWorkIn(refs));

	// per row per render on purpose: a bibliography is short
	function problemsOf(ref: BiblatexReference): BibProblem[] {
		const own = validateEntry(
			ref.entrytype,
			Object.entries(ref)
				.filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
				.map(([k]) => k)
		);
		return [...own, ...(twins.get(ref.key) ?? []).map((t): BibProblem => ({ kind: 'same-work', ...t }))];
	}

	// a key another entry names as its parent (crossref, xdata) is in by that entry's citation
	const named = $derived(
		new Set(
			refs.flatMap((r) =>
				BIB_ENTRYKEY_FIELDS.flatMap((f) => (typeof r[f] === 'string' ? (r[f] as string).split(',') : [])).map((k) => k.trim())
			)
		)
	);

	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
	function matches(ref: BiblatexReference): boolean {
		const text = [ref.key, bibDisplayText(ref.title), bibDisplayText(ref.author), ref.year ?? ref.date ?? ''].join(' ').toLowerCase();
		return words.every((w) => text.includes(w));
	}

	function uncited(ref: BiblatexReference): boolean {
		return !!cited && !cited.all && !cited.keys.has(ref.key) && !named.has(ref.key);
	}
</script>

{#if refs.length === 0}
	<li class="text-muted rounded-container flex h-40 items-center justify-center border border-dashed text-sm">
		{m.bib_no_references_empty()}
	</li>
{:else}
	<!-- by place, not key: a .bib can hold one key twice, a pasted entry or a collaborator's -->
	{#each refs as ref, i (i)}
		{#if matches(ref)}
			{@const problems = problemsOf(ref)}
			{@const selected = ref.key === selectedKey}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions a11y_click_events_have_key_events -->
			<li
				class="group rounded-base flex cursor-pointer items-center gap-2 px-3 py-2 transition-colors {selected
					? 'bg-primary-tint'
					: 'hover:bg-surface-wash'}"
				onclick={() => onEdit(ref)}
			>
				<div class="min-w-0 flex-1">
					<div class="truncate text-sm font-medium">{bibDisplayText(ref.title) || m.bib_untitled_placeholder()}</div>
					<div class="text-muted mt-0.5 flex min-w-0 items-center gap-2 text-xs">
						<span class="truncate">{bibAuthorShort(ref.author) || m.bib_unknown_author_placeholder()} {ref.year || ref.date || ''}</span>
						<span class="text-faint min-w-0 shrink truncate font-mono">{ref.key}</span>
						{#if problems.length > 0}
							<span class="text-warning-ink flex shrink-0 items-center gap-1" use:tip={problems.map(bibProblemText).join('\n')}>
								<AlertTriangle class="size-3" />{problems.length}
							</span>
						{/if}
						{#if uncited(ref)}
							<span class="text-faint shrink-0" use:tip={m.bib_not_cited_tooltip()}>{m.bib_not_cited()}</span>
						{/if}
						{#if !fitsVisualEditor(ref)}
							<span class="text-faint flex shrink-0 items-center gap-1" use:tip={m.bib_raw_badge_list_tooltip()}>
								<Code class="size-3" />{m.bib_raw_badge_text()}
							</span>
						{/if}
					</div>
				</div>
				{#if !readOnly}
					<button
						type="button"
						class="btn-icon btn-icon-xs text-muted hover:preset-tonal hover:text-error-ink shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 {selected
							? 'opacity-100'
							: ''}"
						onclick={(e) => {
							e.stopPropagation();
							onDelete(ref.key);
						}}
						use:tip={m.bib_delete_tooltip()}
					>
						<Trash2 class="size-4" />
					</button>
				{/if}
			</li>
		{/if}
	{/each}
	{#if words.length > 0 && !refs.some(matches)}
		<li class="text-muted px-3 py-6 text-center text-sm">{m.bib_search_empty()}</li>
	{/if}
{/if}
