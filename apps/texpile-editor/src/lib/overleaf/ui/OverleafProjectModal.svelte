<script lang="ts">
	import { Cloud } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import Modal from '$lib/modals/Modal.svelte';
	import { m } from '$lib/paraglide/messages';
	import OverleafProjectList from './OverleafProjectList.svelte';
	import OverleafSignInPanel from './OverleafSignInPanel.svelte';
	import { OverleafPicker } from './overleafPicker.svelte';
	import type { OverleafProjectSummary } from '../native/overleafTypes';

	let { open = $bindable(true) }: { open?: boolean } = $props();

	const picker = new OverleafPicker();
	onMount(() => void picker.start());

	async function openProject(project: OverleafProjectSummary) {
		if (await picker.open(project)) open = false;
	}
</script>

<Modal
	bind:open
	title={m.overleaf_dialog_title()}
	icon={Cloud}
	dismissable={!picker.opening}
	card="max-h-full max-w-lg overflow-y-auto p-5"
>
	<!-- a signed in account is the usual case, so the list waits in place of the sign in page -->
	{#if picker.phase === 'projects' || picker.phase === 'checking'}
		<OverleafProjectList {picker} onOpen={openProject} />
	{:else}
		<OverleafSignInPanel {picker} onCancel={() => (open = false)} />
	{/if}
</Modal>
