<script lang="ts">
	// where a new shared project's files come from: a folder on this computer, or a repo they may write to
	import GitHubMark from '$lib/components/GitHubMark.svelte';
	import { m } from '$lib/paraglide/messages';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';
	import RepoPicker from './RepoPicker.svelte';
	import UploadFolderButton from './UploadFolderButton.svelte';

	const props: { flow: NewCloudProject } = $props();
	const flow = $derived(props.flow);
</script>

<div class="flex flex-col gap-5">
	<UploadFolderButton {flow} note={m.cloud_upload_folder_note()} />
	<div>
		<div class="mb-2 flex items-center gap-2 text-sm font-medium">
			<GitHubMark /><span class="cap-center flex-1">{m.cloud_open_repo()}</span>
		</div>
		<RepoPicker {flow} />
		{#if flow.repos}
			<p class="text-muted mt-2 text-xs">
				{m.cloud_organization_missing()}
				<button class="anchor" onclick={() => flow.allowOrganization()}>{m.cloud_allow_organization()}</button>
			</p>
		{/if}
	</div>
</div>
