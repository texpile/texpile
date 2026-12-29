<script lang="ts">
	// Host-side share dialog: start/stop the session, show the code, count the guests.
	import { tip } from '$lib/components/tooltip.svelte';
	import CustomRelayNote from '$lib/collab/CustomRelayNote.svelte';
	import { isDefaultRelay } from '$lib/collab/relayAddress';
	import { collabHost } from '$lib/collab/hostStore.svelte';
	import { MAX_GUESTS } from '$lib/collab/protocol';
	import { settings } from '$lib/settings';
	import { m } from '$lib/paraglide/messages';
	import { Copy, Check, ShieldCheck, TriangleAlert } from '@lucide/svelte';
	import { joinLinkFor } from '$lib/collab/joinLink.svelte';
	import Modal from '$lib/modals/Modal.svelte';
	import ModalActions from '$lib/modals/ModalActions.svelte';
	import { ensureName } from '$lib/identity/ownName.svelte';

	let {
		open = $bindable(false),
		root,
		onBeforeStart
	}: { open?: boolean; root: string | null; onBeforeStart?: () => Promise<void> } = $props();

	let copied = $state(false);
	let linkCopied = $state(false);

	async function start() {
		if (!root) return;
		// the guests see the host by name: git's, or one asked for now
		if (!(await ensureName(root))) return;
		try {
			// flush the open file's unsaved edits to disk first, so the session seeds current content
			await onBeforeStart?.();
			await collabHost.start(root);
		} catch {
			/* collabHost.lastError carries the message */
		}
	}

	async function copyCode() {
		try {
			await navigator.clipboard.writeText(collabHost.shareCode);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			/* clipboard denied */
		}
	}

	// only offered on the default relay: the public join page cannot reach a session on someone
	// else's relay, and a link that quietly fails is worse than no link
	const linkable = $derived(isDefaultRelay(settings.current.collabRelayUrl));

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(joinLinkFor(collabHost.shareCode));
			linkCopied = true;
			setTimeout(() => (linkCopied = false), 1500);
		} catch {
			/* clipboard denied */
		}
	}

	function endSession() {
		void collabHost.end();
	}

	const guestCount = $derived(collabHost.guestCount());
</script>

<Modal bind:open title={m.share_title()}>
	{#if !collabHost.active}
		<p class="text-muted mb-3 text-sm">{m.share_desc()} {m.share_capacity({ max: MAX_GUESTS })}</p>
		<p class="text-warning-ink mb-4 flex items-start gap-1.5 text-xs">
			<span class="flex h-[1lh] shrink-0 items-center"><TriangleAlert class="text-warning-ink size-3.5" /></span>
			<span>{m.share_trust_warning()}</span>
		</p>
		{#if collabHost.lastError}
			<p class="text-error-ink mb-3 text-sm">{m.share_error_generic({ message: collabHost.lastError })}</p>
		{/if}

		<CustomRelayNote onChange={() => (open = false)} />

		<p class="text-muted border-surface-200-800 mt-4 flex items-start gap-1.5 border-t pt-3 text-xs">
			<span class="flex h-[1lh] shrink-0 items-center"><ShieldCheck class="text-success-ink size-3.5" /></span>
			<span>{m.collab_e2ee_note()}</span>
		</p>

		<ModalActions
			class="mt-4"
			buttons={[
				{
					label: collabHost.status === 'starting' ? m.share_starting() : m.share_start(),
					role: 'primary',
					disabled: collabHost.status === 'starting' || !root,
					onclick: start
				}
			]}
		/>
	{:else}
		<p class="text-muted mb-3 text-sm">{m.share_active_hint()}</p>
		<div class="mb-3">
			<span class="mb-1 block text-sm font-medium">{linkable ? m.share_link_label() : m.share_code_label()}</span>
			<div class="flex items-stretch gap-2">
				<input
					class="input min-w-0 flex-1 py-2 font-mono text-sm tracking-wide"
					readonly
					value={linkable ? joinLinkFor(collabHost.shareCode) : collabHost.shareCode}
					aria-label={linkable ? m.share_link_label() : m.share_code_label()}
					onfocus={(e) => e.currentTarget.select()}
				/>
				<button
					class="btn preset-tonal shrink-0 px-3"
					onclick={linkable ? copyLink : copyCode}
					use:tip={linkable ? m.share_copy_link() : m.share_copy()}
					aria-label={linkable ? m.share_copy_link() : m.share_copy()}
				>
					{#if linkable ? linkCopied : copied}<Check class="size-4" />{:else}<Copy class="size-4" />{/if}
				</button>
			</div>
			<!-- still shown: a code is what you read out over a call, and what someone types into the
			     desktop app by hand. The join field takes either. -->
			{#if linkable}
				<p class="text-muted mt-1.5 text-xs">
					{m.share_or_code()}
					<span class="font-mono select-all">{collabHost.shareCode}</span>
				</p>
			{/if}
		</div>
		<p class="text-muted mb-2 text-sm">
			{m.share_guests_count({ count: guestCount, max: MAX_GUESTS })}
			{#if collabHost.status === 'reconnecting'}<span class="text-warning-ink"> - {m.session_status_reconnecting()}</span>{/if}
		</p>
		{#if collabHost.oversizedText.length}
			<p class="text-warning-ink mb-2 flex items-start gap-1.5 text-xs">
				<span class="flex h-[1lh] shrink-0 items-center"><TriangleAlert class="text-warning-ink size-3.5" /></span>
				<span>{m.share_oversized_warning({ names: collabHost.oversizedText.join(', ') })}</span>
			</p>
		{/if}
		<p class="text-muted border-surface-200-800 mt-4 flex items-start gap-1.5 border-t pt-3 text-xs">
			<span class="flex h-[1lh] shrink-0 items-center"><ShieldCheck class="text-success-ink size-3.5" /></span>
			<span>{m.collab_e2ee_note()}</span>
		</p>
		<ModalActions class="mt-4" buttons={[{ label: m.share_end(), role: 'primary', danger: true, onclick: endSession }]} />
	{/if}
</Modal>
