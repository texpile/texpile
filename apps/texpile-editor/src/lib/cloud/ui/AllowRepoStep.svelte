<script lang="ts">
	// a repo the Texpile app is not allowed on yet: GitHub's page for it, then the project opens
	import { Loader2 } from '@lucide/svelte';
	import GitHubMark from '$lib/components/GitHubMark.svelte';
	import { m } from '$lib/paraglide/messages';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';

	type Props = { flow: NewCloudProject; allowing: NonNullable<NewCloudProject['allowing']> };
	const props: Props = $props();
	const flow = $derived(props.flow);
	const repo = $derived(props.allowing.repo);
</script>

<p class="text-sm">{m.cloud_allow_note({ repo: repo.fullName })}</p>
{#if repo.account.organization}
	<p class="text-muted mt-2 text-sm">{m.cloud_allow_org_note({ organization: repo.account.login })}</p>
{/if}
<div class="mt-4 flex flex-wrap gap-2">
	<button class="btn preset-filled-primary-500" onclick={() => flow.allowRepo()}>
		<GitHubMark /><span class="cap-center">{m.cloud_allow()}</span>
	</button>
	<button class="btn preset-tonal" disabled={flow.checking} onclick={() => void flow.tryAllowed()}>
		{#if flow.checking}<Loader2 class="size-4 animate-spin" />{/if}
		<span class="cap-center">{m.cloud_install_check()}</span>
	</button>
	<button class="btn preset-tonal" onclick={() => flow.backToSource()}><span class="cap-center">{m.cloud_back()}</span></button>
</div>
