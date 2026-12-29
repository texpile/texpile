<script lang="ts">
	import { FolderUp, Loader2 } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';

	type Props = { flow: NewCloudProject; note: string };
	const props: Props = $props();
	const flow = $derived(props.flow);
</script>

<div>
	<button class="btn preset-tonal" disabled={flow.busy} onclick={() => void flow.upload()}>
		{#if flow.uploading}<Loader2 class="size-4 animate-spin" />{:else}<FolderUp class="size-4" />{/if}
		<span class="cap-center">{flow.uploading ? m.cloud_uploading() : m.cloud_upload_folder()}</span>
	</button>
	<p class="text-muted mt-1.5 text-xs">{props.note}</p>
</div>
