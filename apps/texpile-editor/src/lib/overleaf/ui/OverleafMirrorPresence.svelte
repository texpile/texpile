<script lang="ts">
	// a folder mirroring an Overleaf project, in the title bar: who else is in it, and the connection when it is down
	import { LogIn } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
	import SessionFaces from '$lib/collab/presence/SessionFaces.svelte';
	import { titleBarLayout } from '$lib/chrome/titleBarLayout.svelte';
	import TitleBarDivider from '$lib/chrome/TitleBarDivider.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { isMac } from '$lib/platform';
	import { m } from '$lib/paraglide/messages';

	const online = $derived(mirrorStatus.connection === 'online');
	const wrongServer = $derived(mirrorStatus.connection === 'offline' && mirrorStatus.error === 'wrong-server');
	const signInExpired = $derived(wrongServer || (mirrorStatus.connection === 'offline' && mirrorStatus.error === 'signed-out'));
	const label = $derived(
		wrongServer
			? m.overleaf_signin_server({ server: mirrorStatus.server })
			: signInExpired
				? m.overleaf_signin_expired()
				: !online
					? m.mirror_offline_overleaf()
					: mirrorStatus.readOnly
						? m.overleaf_read_only()
						: m.session_collaborating()
	);

	$effect(() => {
		void online;
		untrack(() => titleBarLayout.refit());
	});

	$effect(() => {
		untrack(() => titleBarLayout.setSessionLabelled(true));
		return () => untrack(() => titleBarLayout.setSessionLabelled(false));
	});
</script>

{#if !isMac}<TitleBarDivider />{/if}
{#if signInExpired}
	<button class="app-no-drag title-bar-button text-warning-ink shrink-0 gap-1.5 self-center" onclick={() => void mirrorStatus.signIn?.()}>
		<LogIn class="size-4 shrink-0" /><span class="cap-center whitespace-nowrap">{label}</span>
	</button>
{:else}
	<span class="app-no-drag flex shrink-0 items-center gap-1.5 self-center px-2 text-sm" use:tip={label}>
		<SessionFaces peers={mirrorStatus.peers} />
		{#if titleBarLayout.sessionLabel || !online || mirrorStatus.readOnly}
			<span class="cap-center whitespace-nowrap" class:text-warning-ink={!online}>{label}</span>
		{/if}
	</span>
{/if}
