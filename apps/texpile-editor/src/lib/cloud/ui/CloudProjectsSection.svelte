<script lang="ts">
	// the start screen's shared projects: the owner's own and New Shared Project
	import { onMount, untrack } from 'svelte';
	import { Loader2, Plus } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { cloudAccount } from '../cloudAccount.svelte';
	import { cloudProjects } from '../projects/cloudProjects.svelte';
	import AllSharedProjectsModal from './AllSharedProjectsModal.svelte';
	import NewCloudProjectModal from './NewCloudProjectModal.svelte';
	import { TEXPILE_SERVER } from '../servers/serverAddress';
	import { serverLogin, signedInServers } from '../servers/serverLogin';
	import { serverName } from '../servers/serverNames.svelte';
	import CloudShareModal from './CloudShareModal.svelte';
	import SharedProjectRow from './SharedProjectRow.svelte';
	import { ProjectActions } from './projectActions.svelte';

	type Props = { rowClass: string };
	const props: Props = $props();
	// the start screen fits a default window without scrolling, and the recent folders need room too
	const SHOWN = 3;
	const actions = new ProjectActions();
	const rows = $derived(cloudProjects.rows);
	const logins = $derived(
		signedInServers()
			.map((s) => `${s} ${serverLogin(s)}`)
			.join('\n')
	);
	let newOpen = $state(false);
	let allOpen = $state(false);

	onMount(() => void cloudAccount.refresh());
	// servers are connected and removed in Preferences too, over this screen
	$effect(() => {
		if (logins) untrack(() => void cloudProjects.refresh());
	});
</script>

<div data-cloud-block class="pt-7">
	<div class="mb-1 flex items-center gap-3">
		<span class="text-muted shrink-0 text-xs font-semibold tracking-wider uppercase">{m.start_cloud_heading()}</span>
		<span class="border-surface-200-800 h-px flex-1 border-t"></span>
	</div>
	<button class={props.rowClass} onclick={() => (newOpen = true)}>
		<Plus class="text-muted size-4 shrink-0" />
		<span>{m.start_new_cloud_project()}</span>
	</button>
	{#each rows.slice(0, SHOWN) as project (project.id)}<SharedProjectRow {project} {actions} rowClass={props.rowClass} />{/each}
	{#if cloudProjects.loading}
		<p class="text-muted flex items-center gap-2.5 px-2 py-1.5 text-sm">
			<Loader2 class="size-4 shrink-0 animate-spin" /><span>{m.cloud_projects_loading()}</span>
		</p>
	{/if}
	{#each cloudProjects.failed as server (server)}
		<p class="text-muted flex items-center gap-2 px-2 py-1.5 text-sm">
			<span class="min-w-0 flex-1">
				{server === TEXPILE_SERVER ? m.cloud_projects_failed() : m.cloud_projects_failed_server({ server: serverName(server) })}
			</span>
			<button class="btn btn-sm preset-tonal shrink-0" onclick={() => void cloudProjects.refresh()}>{m.cloud_try_again()}</button>
		</p>
	{/each}
	{#if rows.length > SHOWN}
		<button class="text-muted hover:text-surface-950-50 mt-1 px-2 text-xs" onclick={() => (allOpen = true)}>
			{m.start_recent_show_all({ count: rows.length })}
		</button>
	{/if}
</div>

{#if allOpen}
	<AllSharedProjectsModal bind:open={allOpen} {actions} rowClass={props.rowClass} />
{/if}
{#if newOpen}
	<NewCloudProjectModal bind:open={newOpen} onOpened={(project) => void actions.open(project)} />
{/if}
{#if actions.sharing && actions.shareOpen}
	<CloudShareModal bind:open={actions.shareOpen} project={actions.sharing} />
{/if}
