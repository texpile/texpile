<script lang="ts">
	// a cloud project on its way from the start screen to its folder, or why it did not open
	import { onDestroy } from 'svelte';
	import { Loader2 } from '@lucide/svelte';
	import AppFrame from '$lib/chrome/AppFrame.svelte';
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { joinErrorText } from '$lib/collab/joinErrorText';
	import { m } from '$lib/paraglide/messages';
	import type { CloudProject } from '../cloudApi';
	import { cloudOpening, openCloudProject, stopOpening } from '../projects/openCloudProject';

	type Props = { project: CloudProject; login: string };
	const props: Props = $props();
	const name = $derived(props.project.fullName);

	onDestroy(() => (cloudOpening.current = null));
</script>

<AppFrame>
	<div class="bg-surface-50-950 flex min-h-full flex-1 items-center justify-center p-6">
		<div class="card bg-surface-50-950 border-surface-300-700 w-full max-w-md border p-6 shadow-2xl" data-cloud-opening={name}>
			{#if collabGuest.joinError}
				<h1 class="mb-1 truncate text-xl font-semibold">{name}</h1>
				<p class="text-error-ink mb-5 text-sm">{joinErrorText(collabGuest.joinError, collabGuest.joinErrorVersion, true)}</p>
				<div class="flex justify-end gap-2">
					<button class="btn preset-tonal" onclick={stopOpening}>{m.session_back_home()}</button>
					<button class="btn preset-filled-primary-500" onclick={() => void openCloudProject(props.project, props.login)}
						>{m.cloud_try_again()}</button
					>
				</div>
			{:else}
				<div class="mb-5 flex min-w-0 items-center gap-2.5">
					<Loader2 class="text-muted size-5 shrink-0 animate-spin" />
					<span class="cap-center min-w-0 truncate">{m.cloud_opening({ name })}</span>
				</div>
				<div class="flex justify-end">
					<button class="btn preset-tonal" onclick={stopOpening}>{m.session_cancel()}</button>
				</div>
			{/if}
		</div>
	</div>
</AppFrame>
