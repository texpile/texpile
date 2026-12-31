<script lang="ts">
	// a repo with no LaTeX or Typst file in it: the commits would land in the wrong place if it was picked by mistake
	import { Loader2, TriangleAlert } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import type { CloudRepo } from '../cloudBridge';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';

	type Props = { flow: NewCloudProject; repo: CloudRepo };
	const props: Props = $props();
	const flow = $derived(props.flow);
</script>

<p class="flex items-start gap-2 text-sm font-medium">
	<span class="flex h-[1lh] shrink-0 items-center"><TriangleAlert class="text-warning-ink size-4" /></span>
	<span>{m.cloud_confirm_repo_title()}</span>
</p>
<p class="text-muted mt-2 text-sm">{m.cloud_confirm_repo_note({ branch: props.repo.branch })}</p>
<p class="mt-2 text-sm font-medium break-all">{props.repo.fullName}</p>
<div class="mt-4 flex flex-wrap gap-2">
	<button class="btn preset-filled-primary-500" disabled={flow.busy} onclick={() => void flow.useRepo(props.repo)}>
		{#if flow.busy}<Loader2 class="size-4 animate-spin" />{/if}
		<span class="cap-center">{m.cloud_confirm_repo()}</span>
	</button>
	<button class="btn preset-tonal" disabled={flow.busy} onclick={() => flow.backToSource()}
		><span class="cap-center">{m.cloud_back()}</span></button
	>
</div>
