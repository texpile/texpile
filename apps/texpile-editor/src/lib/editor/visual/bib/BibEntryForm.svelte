<script lang="ts">
	// The typed entry form: type picker, per-type fields, and the citation key under Advanced.
	// BibManager owns the reference list, validation, and the save/commit path.
	import { TriangleAlert } from '@lucide/svelte';
	import {
		bibProblemText,
		getFieldsForType,
		validateEntry,
		type BibProblem,
		type BiblatexReference,
		type SameWork
	} from '$lib/languages/bib/biblatex';
	import { generateLabel } from '$lib/editor/visual/label';
	import { m } from '$lib/paraglide/messages';
	import BibExtraFields from './BibExtraFields.svelte';
	import { fieldLineText } from './bibFieldText';

	let {
		currentReference = $bindable(),
		formErrors,
		entryTypeOptions,
		isEditing,
		readOnly = false,
		twins = [],
		onSave,
		onCancel
	}: {
		currentReference: Partial<BiblatexReference>;
		formErrors: Record<string, string[]>;
		entryTypeOptions: Array<{ value: string; label: string }>;
		isEditing: boolean;
		readOnly?: boolean;
		/** the other entries this one is the same paper as */
		twins?: SameWork[];
		onSave: () => void;
		onCancel: () => void;
	} = $props();

	// what biber would say about this entry, from biblatex's own data model. Advisory, never
	// blocking: an incomplete entry still saves, the same way an incomplete one still compiles.
	const problems = $derived(
		currentReference.entrytype
			? validateEntry(
					currentReference.entrytype,
					Object.entries(currentReference)
						.filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
						.map(([k]) => k)
				)
			: []
	);

	const currentFields = $derived(currentReference.entrytype ? getFieldsForType(currentReference.entrytype) : []);
	const regularFields = $derived(currentFields.filter((f) => f.name !== 'key'));
	const keyField = $derived(currentFields.find((f) => f.name === 'key'));
	const shownFields = $derived(currentFields.map((f) => f.name));
	// an optional field shows once it holds something; the rest are offered by Add field
	const visibleFields = $derived(regularFields.filter((f) => f.required || currentReference[f.name] !== undefined || formErrors[f.name]));
	const hiddenFields = $derived(regularFields.filter((f) => !visibleFields.includes(f)).map((f) => f.name));
</script>

<form
	onsubmit={(e) => {
		e.preventDefault();
		onSave();
	}}
>
	<label class="label mb-3 block">
		<span class="text-sm font-medium">{m.bib_type_label()}</span>
		<select class="input mt-1 w-full" disabled={readOnly} bind:value={currentReference.entrytype}>
			<option value="">{m.bib_select_type_option()}</option>
			{#each entryTypeOptions as opt (opt.value)}<option value={opt.value}>{opt.label}</option>{/each}
		</select>
		{#if formErrors.entrytype}<p class="text-error-ink text-sm">{formErrors.entrytype[0]}</p>{/if}
	</label>

	{#if keyField}
		<label class="label mb-3 block">
			<span class="text-sm font-medium">{m.bib_key_label()}</span>
			<input
				class="input mt-1 w-full font-mono"
				type="text"
				readonly={readOnly}
				spellcheck="false"
				bind:value={currentReference.key}
				placeholder={generateLabel('citation')}
			/>
			{#if formErrors.key}<p class="text-error-ink text-sm">{formErrors.key[0]}</p>{/if}
		</label>
	{/if}

	{#each visibleFields as field (field.name)}
		<label class="label mb-3 block">
			<span class="text-sm font-medium"
				>{field.label}{#if field.required}<span class="text-error-ink">*</span>{/if}</span
			>
			{#if field.type === 'textarea'}
				<textarea
					class="textarea rounded-container mt-1 w-full"
					rows="3"
					readonly={readOnly}
					data-bib-field={field.name}
					placeholder={field.placeholder}
					bind:value={currentReference[field.name]}></textarea>
			{:else}
				<input
					class="input mt-1 w-full"
					type={field.type === 'number' ? 'number' : 'text'}
					readonly={readOnly}
					data-bib-field={field.name}
					placeholder={field.placeholder}
					bind:value={() => fieldLineText(currentReference[field.name]), (text) => (currentReference[field.name] = text)}
				/>
			{/if}
			{#if formErrors[field.name]}<p class="text-error-ink text-sm">{formErrors[field.name][0]}</p>{/if}
		</label>
	{/each}

	{#if currentReference.entrytype}
		<BibExtraFields bind:reference={currentReference} shown={shownFields} offered={hiddenFields} {readOnly} />
	{/if}

	{#if formErrors.form}<p class="text-error-ink text-sm">{formErrors.form[0]}</p>{/if}

	{#if twins.length > 0}
		<!-- biblatex prints both entries without a word, so this says it -->
		<div class="bg-surface-100-900 border-surface-200-800 rounded-container mt-3 flex gap-2.5 border px-3 py-2">
			<TriangleAlert class="text-warning-ink mt-0.5 size-3.5 shrink-0" />
			<ul class="min-w-0 space-y-0.5 text-xs">
				{#each twins as twin (twin.key)}
					<li>{bibProblemText({ kind: 'same-work', ...twin } satisfies BibProblem)}</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if problems.length > 0}
		<div class="bg-surface-100-900 border-surface-200-800 rounded-container mt-3 flex gap-2.5 border px-3 py-2">
			<TriangleAlert class="text-warning-ink mt-0.5 size-3.5 shrink-0" />
			<div class="min-w-0">
				<p class="text-xs font-medium">{m.bib_warnings_heading()}</p>
				<ul class="text-muted mt-1 space-y-0.5 text-xs">
					{#each problems as problem (bibProblemText(problem))}
						<li>{bibProblemText(problem)}</li>
					{/each}
				</ul>
			</div>
		</div>
	{/if}

	{#if !readOnly}
		<div class="mt-3 flex justify-end gap-2">
			{#if isEditing}<button class="btn hover:preset-tonal" type="button" onclick={onCancel}>{m.bib_cancel_button()}</button>{/if}
			<button class="btn preset-filled-primary-500" type="submit"
				>{isEditing ? m.bib_update_reference_button() : m.bib_add_reference_button()}</button
			>
		</div>
	{/if}
</form>
