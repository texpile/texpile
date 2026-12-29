<script lang="ts">
	// shared projects in the Collaboration tab: the switch, and the servers they are kept on
	import { onMount } from 'svelte';
	import { cloudAccount } from '$lib/cloud/cloudAccount.svelte';
	import { selfHostedServers } from '$lib/cloud/servers/selfHostedServers.svelte';
	import CloudEncryptionNote from '$lib/cloud/ui/CloudEncryptionNote.svelte';
	import { settings, updateSettings } from '$lib/settings';
	import { m } from '$lib/paraglide/messages';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import PrefsSwitchRow from '../rows/PrefsSwitchRow.svelte';
	import AddServerForm from './AddServerForm.svelte';
	import SelfHostedServerRow from './SelfHostedServerRow.svelte';
	import TexpileServerRow from './TexpileServerRow.svelte';

	const enabled = $derived(settings.current.cloudEnabled !== false);

	onMount(() => void cloudAccount.refresh());
</script>

<PrefsSwitchRow id="cloud" checked={enabled} onChange={(v) => updateSettings({ cloudEnabled: v })}>
	{#snippet below()}
		<p class="text-muted mt-1 text-xs leading-relaxed">
			<CloudEncryptionNote />
			<a class="anchor ml-2" href="https://texpile.com/privacy" target="_blank" rel="noopener noreferrer">{m.cloud_privacy()}</a>
		</p>
	{/snippet}
</PrefsSwitchRow>
{#if enabled || cloudAccount.login || selfHostedServers.list.length}
	<PrefsRow id="cloud-servers">
		{#snippet after()}
			<div class="border-surface-200-800 divide-surface-200-800 rounded-base mt-3 divide-y border">
				<TexpileServerRow />
				{#each selfHostedServers.list as server (server.address)}<SelfHostedServerRow {server} />{/each}
				{#if enabled}
					<div class="px-3 py-3">
						<PrefsRow id="cloud-add-server" frame="none">
							{#snippet after()}<AddServerForm />{/snippet}
						</PrefsRow>
					</div>
				{/if}
			</div>
		{/snippet}
	</PrefsRow>
{/if}
