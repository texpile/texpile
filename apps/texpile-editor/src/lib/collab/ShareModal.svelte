<script lang="ts">
	// Share: a cloud project's links, or a session hosted from this window
	import CloudShareModal from '$lib/cloud/ui/CloudShareModal.svelte';
	import { ownedCloudProject } from './folderSharing';
	import SessionShareModal from './SessionShareModal.svelte';

	type Props = { open: boolean; root: string | null; onBeforeStart: () => Promise<void> };
	let { open = $bindable(), root, onBeforeStart }: Props = $props();
	const project = $derived(ownedCloudProject());
</script>

{#if project}
	<CloudShareModal bind:open {project} />
{:else}
	<SessionShareModal bind:open {root} {onBeforeStart} />
{/if}
