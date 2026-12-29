<script lang="ts">
	// which server a new shared project goes to; nothing to ask while Texpile's is the only one
	import { m } from '$lib/paraglide/messages';
	import type { NewCloudProject } from '../projects/newCloudProject.svelte';
	import { selfHostedServers } from '../servers/selfHostedServers.svelte';
	import { TEXPILE_SERVER } from '../servers/serverAddress';

	type Props = { flow: NewCloudProject };
	const props: Props = $props();
</script>

{#if selfHostedServers.connected.length}
	<label class="mb-5 block">
		<span class="mb-1 block text-sm font-medium">{m.cloud_server()}</span>
		<select
			class="select w-full text-sm"
			value={props.flow.server}
			disabled={props.flow.busy}
			onchange={(e) => props.flow.choose(e.currentTarget.value)}
		>
			<option value={TEXPILE_SERVER}>Texpile - GitHub</option>
			{#each selfHostedServers.connected as server (server.address)}
				<option value={server.address}>{server.name} - {server.address}</option>
			{/each}
		</select>
	</label>
{/if}
