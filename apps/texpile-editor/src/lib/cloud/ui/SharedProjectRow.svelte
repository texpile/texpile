<script lang="ts">
	import { FolderSync, Loader2, Trash2, Users } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';
	import { serverName } from '../servers/serverNames.svelte';
	import type { KnownProject } from '../projects/knownProjects';
	import type { ProjectActions } from './projectActions.svelte';

	type Props = { project: KnownProject; actions: ProjectActions; rowClass: string };
	const props: Props = $props();
	const { project, actions } = $derived(props);
	const waiting = $derived(actions.waiting === project.id);
	const actionClass = 'btn-icon btn-icon-sm hover:preset-tonal text-muted shrink-0';
</script>

<div class="group flex min-w-0 items-center" data-cloud-project={project.fullName}>
	<button class="{props.rowClass} min-w-0 flex-1" onclick={() => void actions.open(project)} disabled={!!project.paused}>
		{#if waiting}<Loader2 class="text-muted size-4 shrink-0 animate-spin" />{:else}<FolderSync class="text-muted size-4 shrink-0" />{/if}
		<span class="min-w-0 truncate group-hover:underline">{project.fullName}</span>
		{#if project.paused}<span class="badge preset-tonal-warning shrink-0 text-xs">{m.start_cloud_paused()}</span>{/if}
	</button>
	{#if project.server}
		<span class="text-muted max-w-32 shrink-0 truncate pr-2 text-xs group-focus-within:hidden group-hover:hidden"
			>{serverName(project.server)}</span
		>
	{/if}
	<div class="hidden shrink-0 group-focus-within:flex group-hover:flex">
		<button
			class={actionClass}
			onclick={() => void actions.share(project)}
			use:tip={m.cloud_share_title()}
			aria-label={m.cloud_share_title()}
		>
			<Users class="size-4" />
		</button>
		<button
			class={actionClass}
			onclick={() => void actions.remove(project)}
			use:tip={m.cloud_remove_project()}
			aria-label={m.cloud_remove_project()}
		>
			<Trash2 class="size-4" />
		</button>
	</div>
</div>
