<script lang="ts">
	import { ChevronDown, Loader2, RotateCcw } from '@lucide/svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import ModalActions from '$lib/modals/ModalActions.svelte';
	import { userData } from '$lib/storage/userData';
	import { updateSettings } from '$lib/settings';
	import { toaster } from '$lib/modals/toaster-svelte';
	import { m } from '$lib/paraglide/messages';
	import { overleafErrorText } from './overleafErrorText';
	import { DEFAULT_OVERLEAF_SERVER } from './overleafProjectList';
	import type { OverleafPicker } from './overleafPicker.svelte';

	const props: { picker: OverleafPicker; onCancel: () => void } = $props();
	const { picker, onCancel } = $derived(props);

	let serverOpen = $state(!!userData.current.overleafServer && userData.current.overleafServer !== DEFAULT_OVERLEAF_SERVER);
	const waiting = $derived(picker.phase === 'signing-in');
	const checking = $derived(picker.phase === 'checking');

	function turnOff() {
		updateSettings({ overleafEnabled: false });
		toaster.info({ title: m.overleaf_turned_off() });
		onCancel();
	}
</script>

<p class="text-muted mb-2 text-sm">{m.overleaf_signin_desc()}</p>
<p class="text-warning-ink mb-4 text-sm">{m.overleaf_signin_unsupported()}</p>

{#if !checking}
	<button
		type="button"
		class="text-muted hover:text-surface-950-50 inline-flex items-center gap-1 text-xs"
		onclick={() => (serverOpen = !serverOpen)}
	>
		<ChevronDown class="size-3.5 transition-transform {serverOpen ? '' : '-rotate-90'}" />
		<span class="cap-center">{m.overleaf_server_label()}</span>
	</button>
	{#if serverOpen}
		<div class="mt-2 flex items-stretch gap-2">
			<input
				class="input flex-1 text-sm"
				spellcheck="false"
				autocomplete="off"
				disabled={waiting}
				aria-label={m.overleaf_server_label()}
				bind:value={picker.server}
				onkeydown={(e) => e.key === 'Enter' && !waiting && picker.signIn()}
			/>
			<button
				type="button"
				class="btn preset-tonal shrink-0 px-3"
				disabled={waiting || picker.server === DEFAULT_OVERLEAF_SERVER}
				onclick={() => (picker.server = DEFAULT_OVERLEAF_SERVER)}
				use:tip={m.overleaf_server_reset()}
				aria-label={m.overleaf_server_reset()}
			>
				<RotateCcw class="size-4" />
			</button>
		</div>
	{/if}
{/if}

{#if waiting}
	<p class="text-muted mt-4 flex items-center gap-2 text-sm">
		<Loader2 class="size-4 shrink-0 animate-spin" />
		<span>{m.overleaf_signin_waiting()}</span>
	</p>
{:else if picker.signInClosed}
	<p class="text-warning-ink mt-4 text-sm">{m.overleaf_signin_closed()}</p>
{:else if picker.error}
	<p class="text-error-ink mt-4 text-sm">{overleafErrorText(picker.error)}</p>
{/if}

<ModalActions
	class="mt-5"
	buttons={[
		{ label: m.overleaf_turn_off(), role: 'secondary', disabled: waiting, onclick: turnOff },
		{ label: m.session_cancel(), role: 'cancel', onclick: onCancel },
		{ label: m.overleaf_signin_button(), role: 'primary', busy: waiting, disabled: checking, onclick: () => void picker.signIn() }
	]}
/>
