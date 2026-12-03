<script lang="ts">
	import { Loader2 } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { OverleafProjectSummary } from '../native/overleafTypes';

	const props: { project: OverleafProjectSummary; opening: boolean; disabled: boolean; onPick: () => void } = $props();
	const { project, opening, disabled, onPick } = $derived(props);

	const permissionLabel = $derived(
		project.accessLevel === 'readOnly' ? m.overleaf_read_only() : project.accessLevel === 'review' ? m.overleaf_permission_review() : ''
	);
	const updated = $derived(
		project.lastUpdated ? new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' }).format(new Date(project.lastUpdated)) : ''
	);
</script>

<button
	class="hover:preset-tonal rounded-base flex w-full min-w-0 items-center gap-3 px-2 py-1.5 text-left disabled:opacity-50"
	{disabled}
	onclick={onPick}
>
	<span class="flex min-w-0 flex-1 flex-col">
		<span class="truncate text-sm">{project.name}</span>
		{#if project.ownerName}<span class="text-faint truncate text-xs">{project.ownerName}</span>{/if}
	</span>
	{#if permissionLabel}<span class="badge preset-tonal shrink-0 text-xs">{permissionLabel}</span>{/if}
	{#if opening}
		<Loader2 class="text-muted size-4 shrink-0 animate-spin" />
	{:else}
		<span class="text-faint shrink-0 text-xs">{updated}</span>
	{/if}
</button>
