<script lang="ts">
	// names a relay that is not Texpile's: a session on one is only found by people using the same address
	import { settings } from '$lib/settings';
	import { openPreferencesAt } from '$lib/stores/dialogStore';
	import { m } from '$lib/paraglide/messages';
	import { isDefaultRelay } from './relayAddress';

	const props: { onChange?: () => void } = $props();

	function change(): void {
		props.onChange?.();
		openPreferencesAt('collaboration');
	}
</script>

{#if !isDefaultRelay(settings.current.collabRelayUrl)}
	<p class="text-muted text-xs">
		<span class="break-all">{m.collab_relay_custom({ address: settings.current.collabRelayUrl })}</span>
		<button type="button" class="anchor ml-1" onclick={change}>{m.collab_relay_change()}</button>
	</p>
{/if}
