<script lang="ts">
	// the owner's shared projects on every server, and New Shared Project
	import { FolderSync, Plus } from '@lucide/svelte';
	import { startRowClass } from '$lib/modals/start/startRowClass';
	import { m } from '$lib/paraglide/messages';
	import { cloudProjects } from '../projects/cloudProjects.svelte';
	import Modal from '$lib/modals/Modal.svelte';
	import SearchField from '$lib/components/SearchField.svelte';
	import NewCloudProjectModal from './NewCloudProjectModal.svelte';
	import CloudShareModal from './CloudShareModal.svelte';
	import SharedProjectRow from './SharedProjectRow.svelte';
	import SharedProjectsStatus from './SharedProjectsStatus.svelte';
	import { ProjectActions } from './projectActions.svelte';

	let { open = $bindable() }: { open: boolean } = $props();
	const actions = new ProjectActions();
	let query = $state('');
	const rows = $derived(cloudProjects.rows.filter((p) => p.fullName.toLowerCase().includes(query.trim().toLowerCase())));
	let newOpen = $state(false);
</script>

<Modal bind:open title={m.start_cloud_heading()} icon={FolderSync}>
	<SearchField bind:query label={m.start_shared_search()} onEnter={() => query.trim() && rows[0] && void actions.open(rows[0])} />
	<div class="h-72 overflow-y-auto">
		<button class={startRowClass} onclick={() => (newOpen = true)}>
			<Plus class="text-muted size-4 shrink-0" />
			<span>{m.start_new_cloud_project()}</span>
		</button>
		{#each rows as project (project.id)}<SharedProjectRow {project} {actions} rowClass={startRowClass} />{/each}
		{#if query.trim() && !rows.length}<p class="text-muted px-2 py-1.5 text-sm">{m.overleaf_projects_no_match()}</p>{/if}
		<SharedProjectsStatus />
	</div>
</Modal>

{#if newOpen}
	<NewCloudProjectModal bind:open={newOpen} onOpened={(project) => void actions.open(project)} />
{/if}
{#if actions.sharing && actions.shareOpen}
	<CloudShareModal bind:open={actions.shareOpen} project={actions.sharing} />
{/if}
