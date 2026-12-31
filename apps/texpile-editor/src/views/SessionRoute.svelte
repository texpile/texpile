<script lang="ts">
	// The /session route: the join screen until connected, then the SAME WorkspaceView the host
	// uses, driven by the CRDT-backed provider + guest session (no separate guest editor to drift).
	import { fileMode } from '$lib/workspace/fileMode.svelte';
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { guestSession } from '$lib/collab/guestSession';
	import { sessionProvider, GUEST_ROOT } from '$lib/collab/sessionProvider';
	import { dropGuestTypstLsp } from '$lib/languages/typst/intellisense/guest/guestLspExtension';
	import SessionJoin from '$lib/collab/SessionJoin.svelte';
	import WindowDialogs from '$lib/modals/window/WindowDialogs.svelte';
	import { inDemo } from '$lib/demo/inDemo';
	import DemoWelcomeModal from '$lib/demo/DemoWelcomeModal.svelte';
	import WorkspaceSkeleton from '$lib/chrome/WorkspaceSkeleton.svelte';
	import ErrorView from './ErrorView.svelte';
	import WorkspaceView from './workspace/WorkspaceView.svelte';
	import { workspaceRoot, activeFilePath, openFile, fileTree, texFiles } from '$lib/workspace/workspaceStore';
	import { openSessionMirror } from '$lib/collab/mirror/openSessionMirror';
	import { guestLandingFile } from '$lib/collab/guestLandingFile';
	import { toaster } from '$lib/modals/toaster-svelte';
	import { m } from '$lib/paraglide/messages';
	import CloudOpening from '$lib/cloud/ui/CloudOpening.svelte';
	import { cloudOpening, stopOpening } from '$lib/cloud/projects/openCloudProject';
	// collabGuest.joined, not the status: a connected socket is not yet an accepted join, and
	// mounting on status alone flashed the whole workspace up and back down on a bad code
	const joined = $derived(collabGuest.joined);

	let sampleFailed = $state(false);
	if (__WEB__ && inDemo) import('$lib/demo/sampleHost').then((sample) => sample.openSampleFolder()).catch(() => (sampleFailed = true));

	function giveUp(): void {
		if (cloudOpening.current) stopOpening();
		else collabGuest.reset();
	}

	// the desktop app keeps the session in a folder of its own and opens that; the browser has no disk
	let opening = false;
	$effect(() => {
		if (__WEB__ || !joined || opening) return;
		opening = true;
		void openSessionMirror()
			.then((opened) => opened || giveUp())
			.catch((error) => {
				giveUp();
				toaster.error({ title: m.session_mirror_error({ message: error instanceof Error ? error.message : String(error) }) });
			})
			.finally(() => (opening = false));
	});

	async function openFirstFile(): Promise<void> {
		const first = await guestLandingFile();
		if (first && joined && !activeFilePath.current) openFile(first);
	}

	// once per join: a file deleted under the guest later must not hand its keys to another one
	let landed = false;
	$effect(() => {
		if (!__WEB__) return;
		if (joined) {
			if (workspaceRoot.current !== GUEST_ROOT) workspaceRoot.current = GUEST_ROOT;
			fileMode.current = false;
			if (!landed && collabGuest.files.some((f) => f.kind === 'text')) {
				landed = true;
				if (!activeFilePath.current) void openFirstFile();
			}
		} else {
			landed = false;
			// left/ended: don't leak session state into a later host workspace
			if (workspaceRoot.current === GUEST_ROOT) {
				// the LSP client's "server" was this session; fail anything still in flight rather
				// than leave an editor waiting on a host that is gone
				dropGuestTypstLsp();
				workspaceRoot.current = null;
				openFile(null);
				fileTree.current = [];
				texFiles.current = [];
			}
		}
	});
</script>

{#if __WEB__ && joined && workspaceRoot.current === GUEST_ROOT}
	{#key 'guest-session'}
		<WorkspaceView provider={sessionProvider} session={guestSession} />
	{/key}
{:else if cloudOpening.current && collabGuest.status !== 'ended'}
	<CloudOpening {...cloudOpening.current} />
{:else if inDemo}
	{#if sampleFailed}<ErrorView status={500} />{:else}<WorkspaceSkeleton />{/if}
{:else}
	<SessionJoin />
	{#if !__WEB__}<WindowDialogs />{/if}
{/if}
{#if __WEB__ && inDemo && !sampleFailed}<DemoWelcomeModal />{/if}
