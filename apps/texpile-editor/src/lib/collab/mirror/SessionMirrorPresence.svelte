<script lang="ts">
	// a folder mirroring the session this window joined, in the title bar: who else is in it, and the connection when it is down
	import { FolderSync, LogOut, Users } from '@lucide/svelte';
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
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { cloudAccount } from '$lib/cloud/cloudAccount.svelte';
	import { cloudProjects } from '$lib/cloud/projects/cloudProjects.svelte';

	// for the owner of a cloud project
	type Props = { onShare?: () => void };
	const props: Props = $props();

	// the first moment of an open project is not a lost connection
	const online = $derived(mirrorStatus.connection === 'online' || mirrorStatus.connection === 'connecting');
	const cloud = $derived(collabGuest.cloud);
	const label = $derived(
		online
			? cloud
				? m.session_cloud_label()
				: m.session_collaborating()
			: cloud
				? m.mirror_offline_cloud()
				: mirrorStatus.error === 'host-gone'
					? m.session_host_gone()
					: m.mirror_offline_session()
	);
	$effect(() => {
		if (cloud) untrack(() => void cloudAccount.refresh().then(() => cloudProjects.refresh()));
	});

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
	{#if cloud}<FolderSync class="size-4 shrink-0" />{/if}
	<SessionFaces peers={mirrorStatus.peers} />
	{#if titleBarLayout.sessionLabel || !online}
		<span class="cap-center whitespace-nowrap" class:text-warning-ink={!online}>{label}</span>
	{/if}
{/snippet}
<Menu onSelect={(d) => (d.value === 'leave' ? void leave() : d.value === 'share' && props.onShare?.())}>
	<Menu.Trigger class="app-no-drag title-bar-button shrink-0 gap-1.5 self-center">{@render status()}</Menu.Trigger>
	<Portal>
		<Menu.Positioner>
			<Menu.Content class={menuContentClass}>
				{#if props.onShare}
					<Menu.Item value="share" class={menuItemClass}>
						<span class="flex items-center gap-2.5">
							<Users class="size-4 shrink-0" /><Menu.ItemText class="cap-center">{m.session_cloud_share()}</Menu.ItemText>
						</span>
					</Menu.Item>
				{/if}
				<Menu.Item value="leave" class="{menuItemClass} text-error-ink">
					<span class="flex items-center gap-2.5">
						<LogOut class="size-4 shrink-0" /><Menu.ItemText class="cap-center">{m.session_leave()}</Menu.ItemText>
					</span>
				</Menu.Item>
			</Menu.Content>
		</Menu.Positioner>
	</Portal>
</Menu>
