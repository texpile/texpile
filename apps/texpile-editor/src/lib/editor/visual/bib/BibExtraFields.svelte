<script lang="ts">
	import { tick } from 'svelte';
	import type { BiblatexReference } from '$lib/languages/bib/biblatex';
	import { m } from '$lib/paraglide/messages';
	import { fieldLineText } from './bibFieldText';
	import { addableFieldNames, extraFieldNames, fieldNameProblem } from './bibExtraFields';

	let {
		reference = $bindable(),
		shown,
		offered = [],
		readOnly = false
	}: {
		reference: Partial<BiblatexReference>;
		shown: string[];
		/** the type's own fields the form keeps out of sight while empty, offered first */
		offered?: string[];
		readOnly?: boolean;
	} = $props();

	let name = $state('');
	let problem = $state('');
	const inputs: Record<string, HTMLInputElement> = $state({});
	const extras = $derived(extraFieldNames(reference, shown));
	const taken = $derived([...shown.filter((f) => !offered.includes(f)), ...extras]);
	const addable = $derived([...offered, ...addableFieldNames(reference.entrytype ?? '', [...shown, ...extras])]);

	async function addField() {
		const field = name.trim().toLowerCase();
		if (!field) return;
		const found = fieldNameProblem(field, taken);
		if (found) {
			problem = found === 'taken' ? m.bib_add_field_taken({ field }) : m.bib_add_field_invalid();
			return;
		}
		reference[field] = '';
		name = '';
		problem = '';
		await tick();
		(inputs[field] ?? document.querySelector<HTMLInputElement>(`[data-bib-field="${field}"]`))?.focus();
	}
</script>

{#each extras as field (field)}
	<label class="label mb-3 block">
		<span class="text-sm font-medium">{field}</span>
		<input
			class="input mt-1 w-full"
			type="text"
			readonly={readOnly}
			bind:this={inputs[field]}
			bind:value={() => fieldLineText(reference[field]), (text) => (reference[field] = text)}
		/>
	</label>
{/each}
{#if !readOnly}
	<div class="label mb-3 block">
		<label class="text-sm font-medium" for="bib-add-field">{m.bib_add_field_label()}</label>
		<div class="mt-1 flex gap-2">
			<input
				id="bib-add-field"
				class="input w-full"
				type="text"
				list="bib-addable-fields"
				autocomplete="off"
				spellcheck="false"
				placeholder={m.bib_add_field_placeholder()}
				bind:value={name}
				oninput={() => (problem = '')}
				onkeydown={(e) => {
					if (e.key !== 'Enter' || e.isComposing) return;
					e.preventDefault();
					void addField();
				}}
			/>
			<button type="button" class="btn btn-sm preset-filled-primary-500 shrink-0 px-3" onclick={addField}
				><span class="cap-center">{m.bib_add_field_button()}</span></button
			>
		</div>
		<datalist id="bib-addable-fields">
			{#each addable as field (field)}<option value={field}></option>{/each}
		</datalist>
		{#if problem}<p class="text-error-ink text-sm">{problem}</p>{/if}
	</div>
{/if}
