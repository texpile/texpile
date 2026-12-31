<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Plus } from '@lucide/svelte';
	import { cloudAccount } from '$lib/cloud/cloudAccount.svelte';
	import { cloudProjects } from '$lib/cloud/projects/cloudProjects.svelte';
	import { serverLogin, signedInServers } from '$lib/cloud/servers/serverLogin';
	import NewCloudProjectModal from '$lib/cloud/ui/NewCloudProjectModal.svelte';
	import CloudShareModal from '$lib/cloud/ui/CloudShareModal.svelte';
	import { ProjectActions } from '$lib/cloud/ui/projectActions.svelte';
	import SharedProjectRow from '$lib/cloud/ui/SharedProjectRow.svelte';
	import SharedProjectsPicker from '$lib/cloud/ui/SharedProjectsPicker.svelte';
	import SharedProjectsStatus from '$lib/cloud/ui/SharedProjectsStatus.svelte';
	import { layout, updateLayout } from '$lib/storage/layout';
	import { m } from '$lib/paraglide/messages';
	import FoldingRows from './FoldingRows.svelte';
	import type { StartFit } from './startFit.svelte';
	import { MOST } from './startRoom';
	import StartFoldSection from './StartFoldSection.svelte';
	import { startMoreClass, startRowClass } from '$lib/modals/start/startRowClass';

	const props: { fit: StartFit } = $props();
	const { fit } = $derived(props);
	const shown = $derived(fit.shown.projects);
	const open = $derived(layout.current.sharedProjectsOpen);
	const rows = $derived(cloudProjects.rows);
	const actions = new ProjectActions();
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
		if (open && logins) untrack(() => void cloudProjects.refresh());
	});
</script>

<StartFoldSection
	list="projects"
	title={m.start_cloud_heading()}
	{open}
	onToggle={() => void fit.fold(() => updateLayout({ sharedProjectsOpen: !open }))}
>
	<button class={startRowClass} onclick={() => (newOpen = true)}>
		<Plus class="text-muted size-4 shrink-0" />
		<span>{m.start_new_cloud_project()}</span>
	</button>
	<FoldingRows height={Math.min(shown, rows.length) * fit.row}>
		{#each rows.slice(0, MOST.projects) as project, i (project.id)}
			<div data-start-row inert={i >= shown}><SharedProjectRow {project} {actions} rowClass={startRowClass} /></div>
		{/each}
	</FoldingRows>
	<SharedProjectsStatus />
	<FoldingRows height={rows.length > shown ? fit.more : 0}>
		<button class={startMoreClass} data-start-more onclick={() => (allOpen = true)}>{m.start_shared_more()}</button>
	</FoldingRows>
</StartFoldSection>

{#if allOpen}
	<SharedProjectsPicker bind:open={allOpen} />
{/if}
{#if newOpen}
	<NewCloudProjectModal bind:open={newOpen} onOpened={(project) => void actions.open(project)} />
{/if}
{#if actions.sharing && actions.shareOpen}
	<CloudShareModal bind:open={actions.shareOpen} project={actions.sharing} />
{/if}
