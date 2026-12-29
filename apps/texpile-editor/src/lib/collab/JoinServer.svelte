<script lang="ts">
	// the self-hosted server a link leads to
	import { Server } from '@lucide/svelte';
	import { askServerName, serverName } from '$lib/cloud/servers/serverNames.svelte';

	type Props = { server: string };
	const props: Props = $props();
	const name = $derived(serverName(props.server));

	$effect(() => void askServerName(props.server));
</script>

<div class="preset-tonal rounded-base mb-4 flex items-center gap-3 px-3 py-2.5" data-join-server={props.server}>
	<Server class="text-muted size-4 shrink-0" />
	<div class="min-w-0">
		<div class="truncate text-sm">{name}</div>
		{#if name !== props.server}<p class="text-muted truncate text-xs">{props.server}</p>{/if}
	</div>
</div>
