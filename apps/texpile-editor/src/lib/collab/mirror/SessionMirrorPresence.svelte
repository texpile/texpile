<script lang="ts">
	// a folder mirroring the session this window joined, in the title bar: who else is in it, and the connection when it is down
	import { LogOut } from '@lucide/svelte';
	import { Menu, Portal } from '@skeletonlabs/skeleton-svelte';
	import { untrack } from 'svelte';
	import { confirmMirrorLeave } from '$lib/mirror/mirrorLeave';
	import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
	import SessionFaces from '$lib/collab/presence/SessionFaces.svelte';
	import { activeSessionMirror } from './activeSessionMirror.svelte';
	import { titleBarLayout } from '$lib/chrome/titleBarLayout.svelte';
	import TitleBarDivider from '$lib/chrome/TitleBarDivider.svelte';
	import { menuContentClass, menuItemClass } from '$lib/menus/menuStyles';
	import { isMac } from '$lib/platform';
	import { m } from '$lib/paraglide/messages';

	const online = $derived(mirrorStatus.connection === 'online');
	const label = $derived(
		online ? m.session_collaborating() : mirrorStatus.error === 'host-gone' ? m.session_host_gone() : m.mirror_offline_session()
	);

	async function leave() {
		if (await confirmMirrorLeave()) await activeSessionMirror.finish?.();
	}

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
{#snippet status()}
	<SessionFaces peers={mirrorStatus.peers} />
	{#if titleBarLayout.sessionLabel || !online}
		<span class="cap-center whitespace-nowrap" class:text-warning-ink={!online}>{label}</span>
	{/if}
{/snippet}
<Menu onSelect={(d) => d.value === 'leave' && void leave()}>
	<Menu.Trigger class="app-no-drag title-bar-button shrink-0 gap-1.5 self-center">{@render status()}</Menu.Trigger>
	<Portal>
		<Menu.Positioner>
			<Menu.Content class={menuContentClass}>
				<Menu.Item value="leave" class="{menuItemClass} text-error-ink">
					<span class="flex items-center gap-2.5">
						<LogOut class="size-4 shrink-0" /><Menu.ItemText class="cap-center">{m.session_leave()}</Menu.ItemText>
					</span>
				</Menu.Item>
			</Menu.Content>
		</Menu.Positioner>
	</Portal>
</Menu>
