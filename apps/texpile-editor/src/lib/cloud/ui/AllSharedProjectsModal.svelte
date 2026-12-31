<script lang="ts">
	import { FolderSync } from '@lucide/svelte';
	import Modal from '$lib/modals/Modal.svelte';
	import { m } from '$lib/paraglide/messages';
	import { cloudProjects } from '../projects/cloudProjects.svelte';
	import SharedProjectRow from './SharedProjectRow.svelte';
	import type { ProjectActions } from './projectActions.svelte';

	type Props = { open: boolean; actions: ProjectActions; rowClass: string };
	let { open = $bindable(), actions, rowClass }: Props = $props();
</script>

<Modal bind:open title={m.start_cloud_heading()} icon={FolderSync}>
	{#each cloudProjects.rows as project (project.id)}<SharedProjectRow {project} {actions} {rowClass} />{/each}
</Modal>
