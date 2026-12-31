<script lang="ts">
	// below a list of shared projects: still loading, or a server that gave no answer
	import { Loader2 } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { cloudProjects } from '../projects/cloudProjects.svelte';
	import { TEXPILE_SERVER } from '../servers/serverAddress';
	import { serverName } from '../servers/serverNames.svelte';
</script>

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
