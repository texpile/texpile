<script lang="ts">
	import { registerCommands } from '$lib/keybindings/commands/commandRegistry';
	import { navigate } from '$lib/router.svelte';
	import { Cloud, FolderGit2, FolderInput, FolderOpen, Settings, Users } from '@lucide/svelte';
	import AppFrame from '$lib/chrome/AppFrame.svelte';
	import { pickFolder, isDesktop } from '$lib/workspace/fileSystem';
	import { recentFolders } from '$lib/workspace/workspaceStore';
	import { settings } from '$lib/settings';
	import { onMount } from 'svelte';
	import { mark } from '$lib/debug/startupDoctor';
	import { openFolderInWindow } from '$lib/workspace/openWorkspace';
	import { warnMissingFolder } from '$lib/workspace/missingFolder';
	import { m } from '$lib/paraglide/messages';
	import { takePreferencesReopen } from '$lib/stores/dialogStore';
	import GitDialogsHost from '$lib/modals/workspace/GitDialogsHost.svelte';
	import { startClone } from '$lib/workspace/scm/remote/cloneFlow';
	import { canOpenOverleaf } from '$lib/overleaf/ui/canOpenOverleaf';
	import { canClone } from '$lib/workspace/scm/remote/gitClone';
	import StartActionRow, { type StartAction } from './start/StartActionRow.svelte';
	import RecentFoldersSection from './start/RecentFoldersSection.svelte';
	import SharedProjectsSection from './start/SharedProjectsSection.svelte';
	import StartBrand from './start/StartBrand.svelte';
	import StartSectionHeader from './start/StartSectionHeader.svelte';
	import { StartFit } from './start/startFit.svelte';
	import { cloudProjects } from '$lib/cloud/projects/cloudProjects.svelte';
	import { layout } from '$lib/storage/layout';

	let busy = $state(false);
	let error = $state<string | null>(null);
	let prefsOpen = $state(false); // the menu bar isn't on this screen, so settings need a way in from here

	// prefs chains into the editor bundle (it reaches harper via spellcheck), so it loads on first open
	// instead of riding in the boot chunk
	let PrefsDialog = $state<typeof import('$lib/modals/window/PreferencesDialog.svelte').default | null>(null);

	async function showPrefs() {
		PrefsDialog ??= (await import('$lib/modals/window/PreferencesDialog.svelte')).default;
		prefsOpen = true;
	}

	// the Overleaf host rides in this chunk, so it loads on first open like prefs
	let OverleafModal = $state<typeof import('$lib/overleaf/ui/OverleafProjectModal.svelte').default | null>(null);
	let overleafOpen = $state(false);

	async function showOverleaf() {
		OverleafModal ??= (await import('$lib/overleaf/ui/OverleafProjectModal.svelte')).default;
		overleafOpen = true;
	}

	// WorkspaceView is route-split (App.svelte); kick its chunk off as soon as an open begins so
	// it streams while the folder scans. failures are non-fatal here: App's own loader retries
	// and owns the error path
	function preloadWorkspace() {
		return void import('./workspace/WorkspaceView.svelte').catch(() => {});
	}

	async function openFolder(path?: string) {
		preloadWorkspace();
		error = null;
		const root = path ?? (await pickFolder());
		if (!root) return;
		busy = true;
		try {
			// 'elsewhere' means another window already had it and was focused: stay on the start screen
			// not awaited: the prompt is modal on its own, and awaiting it kept the busy spinner up behind it
			if ((await openFolderInWindow(root)) === 'missing') void warnMissingFolder(root);
		} catch (e) {
			error = e instanceof Error ? e.message : m.start_error_open_folder();
		} finally {
			busy = false;
		}
	}

	// the clone dialog stays up until the folder exists, then this opens it like any other
	function cloneRepository() {
		preloadWorkspace();
		error = null;
		void startClone(async (path) => {
			busy = true;
			try {
				if ((await openFolderInWindow(path)) === 'missing') error = m.start_error_open_folder();
			} finally {
				busy = false;
			}
		});
	}

	const sharedProjects = $derived(isDesktop() && settings.current.cloudEnabled !== false);
	const fit = new StartFit(() => ({
		recents: { total: recentFolders.current.length, open: layout.current.recentFoldersOpen },
		projects: { total: cloudProjects.rows.length, open: sharedProjects && layout.current.sharedProjectsOpen }
	}));
	const overleaf = $derived(canOpenOverleaf());
	const git = $derived(canClone());
	const openFrom = $derived<StartAction | null>(
		overleaf && git
			? {
					icon: FolderInput,
					label: m.start_open_from(),
					menu: [
						{ label: m.start_from_overleaf(), run: () => void showOverleaf() },
						{ label: m.start_from_git(), run: cloneRepository }
					]
				}
			: overleaf
				? { icon: Cloud, label: m.start_open_overleaf(), run: () => void showOverleaf() }
				: git
					? { icon: FolderGit2, label: m.start_clone_repository(), run: cloneRepository }
					: null
	);

	// NOTE: session restore no longer lives here. The main process remembers the open folders
	// (settings.openFolders) and pushes a main:open-folder to each restored window at launch;
	// App.svelte handles it. A StartView-side auto-reopen would make every NEW window reopen
	// the last folder too.

	onMount(() => {
		mark('start-screen');
		if (takePreferencesReopen()) void showPrefs();
	});

	// Ctrl+O off macOS, where no native menu carries it; a Mac's start screen menu takes Cmd+O first
	$effect(() =>
		registerCommands([
			{ id: 'file.preferences', run: () => void showPrefs() },
			{ id: 'file.openFolder', enabled: () => !busy, run: () => void openFolder() },
			...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
				id: `start.openRecent${n}`,
				enabled: () => !busy && !!recentFolders.current[n - 1],
				run: () => void openFolder(recentFolders.current[n - 1])
			}))
		])
	);
</script>

<svelte:head><title>Texpile</title></svelte:head>

<!-- my-auto rather than centering the container: a tall list on a short window would otherwise
     push the top above the scroll origin, where it can't be reached -->
<AppFrame>
	<div class="flex min-h-full shrink-0 justify-center px-6 py-6 [@media(min-height:44rem)]:py-12">
		<div class="my-auto w-full max-w-md" use:fit.attach data-folding={fit.folding || undefined}>
			<StartBrand />

			<StartSectionHeader title={m.start_heading()} />
			<StartActionRow
				action={{ icon: FolderOpen, label: m.start_open_folder(), keys: 'file.openFolder', busy, run: () => void openFolder() }}
			/>
			{#if openFrom}<StartActionRow action={{ ...openFrom, disabled: busy }} />{/if}
			<StartActionRow action={{ icon: Users, label: m.start_join_session(), run: () => navigate('/session') }} />
			<StartActionRow action={{ icon: Settings, label: m.menubar_preferences(), keys: 'file.preferences', run: () => void showPrefs() }} />

			{#if error}
				<p class="text-error-ink mt-2 px-2 text-sm">{error}</p>
			{/if}

			{#if recentFolders.current.length}
				<RecentFoldersSection folders={recentFolders.current} {fit} disabled={busy} onOpen={(folder) => void openFolder(folder)} />
			{/if}
			{#if sharedProjects}<SharedProjectsSection {fit} />{/if}
		</div>
	</div>
</AppFrame>

<!-- the clone dialog, and git's sign-in questions while it runs -->
<GitDialogsHost />

{#if OverleafModal && overleafOpen}
	<OverleafModal bind:open={overleafOpen} />
{/if}

{#if PrefsDialog}
	<PrefsDialog bind:open={prefsOpen} />
{/if}
