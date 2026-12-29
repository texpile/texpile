<script lang="ts">
	// who can read a project on this server
	import { m } from '$lib/paraglide/messages';
	import CloudEncryptionNote from './CloudEncryptionNote.svelte';

	type Props = { server: string };
	const props: Props = $props();
</script>

{#if props.server}{m.cloud_server_reads_note()}{:else}<CloudEncryptionNote />{/if}
