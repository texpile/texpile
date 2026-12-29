<script lang="ts">
	import { Server } from '@lucide/svelte';
	import { selfHostedServers, type SelfHostedServer } from '$lib/cloud/servers/selfHostedServers.svelte';
	import { promptAsk } from '$lib/modals/confirm.svelte';
	import { m } from '$lib/paraglide/messages';
	import ServerRow from './ServerRow.svelte';

	type Props = { server: SelfHostedServer };
	const props: Props = $props();
	const { address, name, login, signedOut } = $derived(props.server);

	async function remove() {
		const go = await promptAsk({
			title: m.cloud_server_remove_title({ name }),
			message: m.cloud_server_remove_detail({ name }),
			buttons: [
				{ id: 'remove', label: m.cloud_remove_link(), primary: true },
				{ id: 'cancel', label: m.cloud_cancel() }
			],
			cancelId: 'cancel'
		});
		if (go === 'remove') await selfHostedServers.remove(address);
	}
</script>

<ServerRow icon={Server} {name} detail="{address} - {login}" problem={signedOut ? m.cloud_server_key_again() : undefined}>
	<button class="btn btn-sm preset-tonal shrink-0" onclick={() => void remove()}>{m.cloud_remove_link()}</button>
</ServerRow>
