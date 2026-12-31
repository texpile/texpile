<script lang="ts">
	import { onMount } from 'svelte';
	import { Loader2 } from '@lucide/svelte';
	import Modal from '$lib/modals/Modal.svelte';
	import { m } from '$lib/paraglide/messages';
	import { NewCloudProject } from '../projects/newCloudProject.svelte';
	import AllowRepoStep from './AllowRepoStep.svelte';
	import CloudEncryptionNote from './CloudEncryptionNote.svelte';
	import CloudSourcePicker from './CloudSourcePicker.svelte';
	import ConfirmRepoStep from './ConfirmRepoStep.svelte';
	import ConnectGitHubButton from './ConnectGitHubButton.svelte';
	import ServerSelect from './ServerSelect.svelte';
	import UploadFolderButton from './UploadFolderButton.svelte';
	import { serverName } from '../servers/serverNames.svelte';
	import type { CloudProject } from '../cloudApi';

	type Props = { open: boolean; onOpened: (project: CloudProject) => void };
	let { open = $bindable(), onOpened }: Props = $props();
	const flow = new NewCloudProject((project) => {
		open = false;
		onOpened(project);
	});

	onMount(() => flow.start());
</script>

<svelte:window onfocus={() => flow.onFocus()} />

<Modal bind:open title={m.cloud_new_title()}>
	<ServerSelect {flow} />
	{#if flow.server}
		<UploadFolderButton {flow} note={m.cloud_upload_server_note({ server: serverName(flow.server) })} />
		<p class="text-muted mt-4 text-xs">{m.cloud_server_reads_note()}</p>
	{:else if flow.step === 'checking'}
		<p class="text-muted reveal-late flex h-24 items-center justify-center gap-2 text-sm">
			<Loader2 class="size-4 shrink-0 animate-spin" /><span class="cap-center">{m.cloud_checking()}</span>
		</p>
	{:else if flow.step === 'connect'}
		<p class="text-muted text-sm">{m.cloud_new_connect_note()}</p>
		<p class="text-muted mt-2 text-sm"><CloudEncryptionNote /></p>
		<p class="text-muted mt-2 mb-4 text-sm">{m.cloud_free_note()}</p>
		<ConnectGitHubButton onclick={() => void flow.connect()} />
	{:else if flow.allowing}
		<AllowRepoStep {flow} allowing={flow.allowing} />
	{:else if flow.confirming}
		<ConfirmRepoStep {flow} repo={flow.confirming} />
	{:else}
		<CloudSourcePicker {flow} />
		<p class="text-muted mt-4 text-xs">{m.cloud_free_note()}</p>
	{/if}
	{#if flow.error}<p class="text-error-ink mt-3 text-sm">{flow.error}</p>{/if}
</Modal>
