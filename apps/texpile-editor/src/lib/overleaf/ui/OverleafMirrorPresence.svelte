<script lang="ts">
	// a folder mirroring an Overleaf project, in the title bar: who else is in it, and the connection when it is down
	import { ExternalLink, LogIn, LogOut } from '@lucide/svelte';
	import { Menu, Portal } from '@skeletonlabs/skeleton-svelte';
	import { untrack } from 'svelte';
	import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
	import SessionFaces from '$lib/collab/presence/SessionFaces.svelte';
	import { titleBarLayout } from '$lib/chrome/titleBarLayout.svelte';
	import TitleBarDivider from '$lib/chrome/TitleBarDivider.svelte';
	import { menuContentClass, menuGroupLabelClass, menuItemClass, separatorClass } from '$lib/menus/menuStyles';
	import { isMac } from '$lib/platform';
	import { m } from '$lib/paraglide/messages';

	const props: { onClose?: () => void } = $props();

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

	function choose(value: string) {
		if (value === 'open') window.open(mirrorStatus.projectUrl, '_blank', 'noopener,noreferrer');
		if (value === 'close') props.onClose?.();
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
{#if signInExpired}
	<button class="app-no-drag title-bar-button text-warning-ink shrink-0 gap-1.5 self-center" onclick={() => void mirrorStatus.signIn?.()}>
		<LogIn class="size-4 shrink-0" /><span class="cap-center whitespace-nowrap">{label}</span>
	</button>
{:else}
	<Menu onSelect={(d) => choose(d.value)}>
		<Menu.Trigger class="app-no-drag title-bar-button shrink-0 gap-1.5 self-center">
			<SessionFaces peers={mirrorStatus.peers} />
			{#if titleBarLayout.sessionLabel || !online || mirrorStatus.readOnly}
				<span class="cap-center whitespace-nowrap" class:text-warning-ink={!online}>{label}</span>
			{/if}
		</Menu.Trigger>
		<Portal>
			<Menu.Positioner>
				<Menu.Content class={menuContentClass}>
					<Menu.ItemGroup>
						<Menu.ItemGroupLabel class={menuGroupLabelClass}>{m.overleaf_menu_title()}</Menu.ItemGroupLabel>
						{#if mirrorStatus.projectUrl}
							<Menu.Item value="open" class={menuItemClass}>
								<span class="flex items-center gap-2.5">
									<ExternalLink class="size-4 shrink-0" /><Menu.ItemText class="cap-center">{m.overleaf_open_in_browser()}</Menu.ItemText>
								</span>
							</Menu.Item>
						{/if}
					</Menu.ItemGroup>
					{#if props.onClose}
						<Menu.Separator class={separatorClass} />
						<Menu.Item value="close" class="{menuItemClass} text-error-ink">
							<span class="flex items-center gap-2.5">
								<LogOut class="size-4 shrink-0" /><Menu.ItemText class="cap-center">{m.overleaf_close_project()}</Menu.ItemText>
							</span>
						</Menu.Item>
					{/if}
				</Menu.Content>
			</Menu.Positioner>
		</Portal>
	</Menu>
{/if}
