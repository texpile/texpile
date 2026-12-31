<script lang="ts">
	// a cloud project's links: one per person or group, each removable on its own
	import Modal from '$lib/modals/Modal.svelte';
	import { promptAsk } from '$lib/modals/confirm.svelte';
	import { m } from '$lib/paraglide/messages';
	import { ProjectLinks } from './projectLinks.svelte';
	import CloudLinkRow from './CloudLinkRow.svelte';
	import CloudPrivacyNote from './CloudPrivacyNote.svelte';
	import AddCloudLinkRow from './AddCloudLinkRow.svelte';
	import type { CloudProject } from '../cloudApi';

	type Props = { open: boolean; project: CloudProject };
	let { open = $bindable(), project }: Props = $props();
	const links = new ProjectLinks(() => project);

	async function replaceOwn() {
		const go = await promptAsk({
			title: m.cloud_new_link_title(),
			message: m.cloud_new_link_detail(),
			buttons: [
				{ id: 'replace', label: m.cloud_new_link(), primary: true },
				{ id: 'cancel', label: m.cloud_cancel() }
			],
			cancelId: 'cancel'
		});
		if (go === 'replace') await links.replaceOwn();
	}
</script>

<Modal bind:open title={m.cloud_share_title()} card="max-h-full w-full max-w-lg overflow-y-auto p-5">
	<p class="text-muted mb-1 text-sm">{m.cloud_share_desc()}</p>
	<div>
		{#each links.shown as link (link.id)}
			<CloudLinkRow
				{link}
				server={project.server}
				busy={links.busy.has(link.id)}
				onRole={(role) => void links.changeRole(link.id, role)}
				onRemove={() => void links.remove(link.id)}
				onReplace={() => void replaceOwn()}
			/>
		{/each}
	</div>
	<AddCloudLinkRow busy={links.adding} onAdd={(name, role) => links.add(name, role)} />
	{#if links.error}<p class="text-error-ink mt-2 text-sm">{links.error}</p>{/if}
	<p class="text-muted border-surface-200-800 mt-4 border-t pt-3 text-xs"><CloudPrivacyNote server={project.server} /></p>
</Modal>
