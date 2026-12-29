<script lang="ts">
	import { Loader2 } from '@lucide/svelte';
	import { selfHostedServers } from '$lib/cloud/servers/selfHostedServers.svelte';
	import { m } from '$lib/paraglide/messages';

	let address = $state('');
	let key = $state('');
	let error = $state('');
	let adding = $state(false);

	async function add(e: SubmitEvent) {
		e.preventDefault();
		adding = true;
		error = await selfHostedServers.add(address, key);
		adding = false;
		if (!error) address = key = '';
	}
</script>

<form class="mt-3 flex gap-2" onsubmit={add}>
	<input
		class="input min-w-0 flex-1 text-sm"
		placeholder="texpile.example.org"
		aria-label={m.cloud_server_address()}
		autocomplete="off"
		spellcheck="false"
		bind:value={address}
		oninput={() => (error = '')}
	/>
	<input
		class="input min-w-0 flex-1 text-sm"
		type="password"
		placeholder={m.cloud_server_key()}
		aria-label={m.cloud_server_key()}
		autocomplete="off"
		bind:value={key}
		oninput={() => (error = '')}
	/>
	<button class="btn btn-sm preset-filled-primary-500 shrink-0 px-3" disabled={adding || !address.trim() || !key.trim()}>
		{#if adding}<Loader2 class="size-4 animate-spin" />{/if}<span class="cap-center">{m.cloud_add_server()}</span>
	</button>
</form>
{#if error}
	<p class="text-error-ink mt-2 text-xs" {@attach (line) => line.scrollIntoView({ block: 'nearest' })}>{error}</p>
{/if}
