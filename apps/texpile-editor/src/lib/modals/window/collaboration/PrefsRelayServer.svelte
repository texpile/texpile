<script lang="ts">
	import { RotateCcw } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { collabHost } from '$lib/collab/hostStore.svelte';
	import { isDefaultRelay } from '$lib/collab/relayAddress';
	import { DEFAULT_COLLAB_RELAY_URL, settings, updateSettings } from '$lib/settings';
	import PrefsRow from '../rows/PrefsRow.svelte';
	import { m } from '$lib/paraglide/messages';

	const live = $derived(collabHost.active || collabGuest.joined);

	// the field while it is edited, which may be empty; the setting then holds the default
	let typed = $state<string | null>(null);

	function edit(value: string): void {
		typed = value;
		updateSettings({ collabRelayUrl: value.trim() || DEFAULT_COLLAB_RELAY_URL });
	}
</script>

<PrefsRow id="collab-relay" why={live ? m.prefs_collab_relay_live() : undefined}>
	{#snippet after()}
		<div class="mt-3 flex gap-2">
			<input
				class="input min-w-0 flex-1 text-sm"
				aria-label={m.prefs_collab_relay()}
				autocomplete="off"
				spellcheck="false"
				disabled={live}
				value={typed ?? settings.current.collabRelayUrl}
				oninput={(e) => edit(e.currentTarget.value)}
				onblur={() => (typed = null)}
			/>
			<button
				type="button"
				class="btn preset-tonal shrink-0 px-3"
				disabled={live || isDefaultRelay(settings.current.collabRelayUrl)}
				use:tip={m.collab_relay_reset_title()}
				aria-label={m.collab_relay_reset()}
				onclick={() => updateSettings({ collabRelayUrl: DEFAULT_COLLAB_RELAY_URL })}
			>
				<RotateCcw class="size-4" />
			</button>
		</div>
	{/snippet}
</PrefsRow>
