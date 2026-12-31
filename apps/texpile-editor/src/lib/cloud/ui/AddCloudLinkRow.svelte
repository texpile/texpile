<script lang="ts">
	import { Loader2 } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import type { CloudRole } from '../cloudApi';

	type Props = { busy: boolean; /** false when it was not added */ onAdd: (name: string, role: CloudRole) => Promise<boolean> };
	const props: Props = $props();
	let name = $state('');
	let role = $state<CloudRole>('edit');

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim() || props.busy) return;
		if (await props.onAdd(name.trim(), role)) name = '';
	}
</script>

<form class="flex items-stretch gap-2 pt-3" onsubmit={add}>
	<input
		class="input min-w-0 flex-1 text-sm"
		maxlength={60}
		placeholder={m.cloud_link_name()}
		aria-label={m.cloud_link_name()}
		bind:value={name}
	/>
	<select class="select w-32 shrink-0 text-sm" bind:value={role}>
		<option value="edit">{m.cloud_can_edit()}</option>
		<option value="view">{m.cloud_can_view()}</option>
	</select>
	<button type="submit" class="btn btn-sm preset-filled-primary-500 shrink-0 px-3" disabled={props.busy || !name.trim()}>
		{#if props.busy}<Loader2 class="size-4 animate-spin" />{/if}<span class="cap-center">{m.cloud_add_link()}</span>
	</button>
</form>
