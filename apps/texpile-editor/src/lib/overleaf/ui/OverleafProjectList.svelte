<script lang="ts">
	import { Loader2, LogOut, Search } from '@lucide/svelte';
	import InitialAvatar from '$lib/components/InitialAvatar.svelte';
	import { m } from '$lib/paraglide/messages';
	import { overleafErrorText } from './overleafErrorText';
	import { listOverleafProjects } from './overleafProjectList';
	import OverleafProjectRow from './OverleafProjectRow.svelte';
	import type { OverleafPicker } from './overleafPicker.svelte';
	import type { OverleafProjectSummary } from '../native/overleafTypes';

	const props: { picker: OverleafPicker; onOpen: (project: OverleafProjectSummary) => void } = $props();
	const { picker, onOpen } = $derived(props);

	const shown = $derived(listOverleafProjects(picker.projects, picker.query));
	const emptyText = $derived(
		listOverleafProjects(picker.projects, '').length === 0 ? m.overleaf_projects_none() : m.overleaf_projects_no_match()
	);
</script>

{#if picker.account}
	{@const { name, email } = picker.account}
	<div class="border-surface-200-800 rounded-base mb-3 flex items-center gap-3 border p-2.5">
		<InitialAvatar name={name || email} class="size-8 text-sm" />
		<div class="min-w-0 flex-1">
			<p class="truncate text-sm font-medium">{name || email}</p>
			{#if name}<p class="text-muted truncate text-xs">{email}</p>{/if}
		</div>
		<button class="btn btn-sm preset-tonal shrink-0" onclick={() => void picker.signOut()} disabled={!!picker.opening}>
			<LogOut class="size-4" /><span class="cap-center">{m.overleaf_sign_out()}</span>
		</button>
	</div>
{:else}
	<div class="mb-3 h-[62px]"></div>
{/if}

<label class="relative mb-2 block">
	<Search class="text-muted pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
	<input
		class="input w-full pl-8 text-sm"
		placeholder={m.overleaf_projects_search()}
		aria-label={m.overleaf_projects_search()}
		autocomplete="off"
		spellcheck="false"
		bind:value={picker.query}
		{@attach (input) => input.focus()}
		onkeydown={(e) => e.key === 'Enter' && shown[0] && onOpen(shown[0])}
	/>
</label>

{#if picker.error}
	<p class="text-error-ink mb-2 px-2 text-sm">{overleafErrorText(picker.error)}</p>
{/if}

<div class="h-72 overflow-y-auto">
	{#if picker.loading}
		<p class="text-muted flex items-center gap-2 px-2 py-1.5 text-sm">
			<Loader2 class="size-4 shrink-0 animate-spin" />
			<span>{m.overleaf_projects_loading()}</span>
		</p>
	{:else if shown.length === 0 && !picker.error}
		<p class="text-muted px-2 py-1.5 text-sm">{emptyText}</p>
	{:else}
		{#each shown as project (project.id)}
			<OverleafProjectRow {project} opening={picker.opening === project.id} disabled={!!picker.opening} onPick={() => onOpen(project)} />
		{/each}
	{/if}
</div>
