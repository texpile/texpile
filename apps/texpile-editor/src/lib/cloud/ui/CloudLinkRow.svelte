<script lang="ts">
	// one person's link: who it is for, what it may do, Copy and Remove; the owner's own gets New Link in place of Remove
	import { Check, Copy } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { projectLinkFor } from '$lib/collab/joinLink.svelte';
	import { m } from '$lib/paraglide/messages';
	import type { CloudLink, CloudRole } from '../cloudApi';

	type Props = {
		link: CloudLink;
		server: string;
		busy: boolean;
		onRole: (role: CloudRole) => void;
		onRemove: () => void;
		onReplace: () => void;
	};
	const props: Props = $props();
	const url = $derived(projectLinkFor(props.link.code, props.server));
	let copied = $state(false);

	async function copy() {
		await navigator.clipboard.writeText(url).catch(() => {});
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<div class="border-surface-200-800 border-b py-3 last:border-b-0" data-cloud-link={props.link.name}>
	<div class="mb-1.5 flex items-center gap-2 text-sm">
		<span class="min-w-0 truncate font-medium">{props.link.name}</span>
		{#if props.link.own}
			<span class="text-muted shrink-0 text-xs">{m.cloud_link_you()}</span>
		{:else}
			<select
				class="select ml-auto w-32 shrink-0 text-sm"
				value={props.link.role}
				disabled={props.busy}
				aria-label={m.cloud_link_access({ name: props.link.name })}
				onchange={(e) => props.onRole(e.currentTarget.value as CloudRole)}
			>
				<option value="edit">{m.cloud_can_edit()}</option>
				<option value="view">{m.cloud_can_view()}</option>
			</select>
		{/if}
	</div>
	<div class="flex items-stretch gap-2">
		<input
			class="input min-w-0 flex-1 font-mono text-xs"
			readonly
			value={url}
			aria-label={m.cloud_copy_link()}
			onfocus={(e) => e.currentTarget.select()}
		/>
		<button class="btn preset-tonal shrink-0 px-3" onclick={copy} use:tip={m.cloud_copy_link()} aria-label={m.cloud_copy_link()}>
			{#if copied}<Check class="size-4" />{:else}<Copy class="size-4" />{/if}
		</button>
		{#if props.link.own}
			<button class="btn btn-sm preset-tonal shrink-0 px-3" disabled={props.busy} onclick={props.onReplace}>{m.cloud_new_link()}</button>
		{:else}
			<button class="btn btn-sm preset-tonal shrink-0 px-3" disabled={props.busy} onclick={props.onRemove}>{m.cloud_remove_link()}</button>
		{/if}
	</div>
</div>
