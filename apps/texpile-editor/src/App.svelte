<script lang="ts">
	import { onMount } from 'svelte';
	import { navigate, route } from '$lib/router.svelte';
	import { nativeBridge, openNewWindow } from '$lib/workspace/fileSystem';
	import { registerCommands } from '$lib/keybindings/commands/commandRegistry';
	import { openFileInWindow, openFolderInWindow } from '$lib/workspace/openWorkspace';
	import { warnMissingFolder } from '$lib/workspace/missingFolder';
	import { settings, loadSettings } from '$lib/settings';
	import { checkForUpdate, updateModalOpen } from '$lib/updates';
	import UpdateAvailableModal from '$lib/modals/window/UpdateAvailableModal.svelte';
	import WhatsNewModal from '$lib/modals/window/WhatsNewModal.svelte';
	import { entriesToShow, whatsNewOpen } from '$lib/whatsNew';
	import { nameFromJoinLink, pendingJoin, pendingJoinName, targetFromJoinLink } from '$lib/collab/joinLink.svelte';
	import { themeFromLink } from '$lib/customThemes/themeLink';
	import { themeGallery } from '$lib/customThemes/themeGallery.svelte';
	import { openPreferencesAt } from '$lib/stores/dialogStore';
	import { sweepTempFolders } from '$lib/mirror/tempFolder';
	import { watchForNewDeploy } from '$lib/collab/webDeployNotice';

	// every released CHANGELOG.md entry, injected at build (vite.config)
	const whatsNew = __WHATS_NEW__;
	// the panel is opened from Help / the start screen, never thrown at you on launch
	const whatsNewEntries = $derived(entriesToShow(whatsNew, settings.current.whatsNewSeen));

	import StartView from './views/StartView.svelte';
	import ErrorView from './views/ErrorView.svelte';
	import WorkspaceSkeleton from '$lib/chrome/WorkspaceSkeleton.svelte';

	// route-split: StartView stays static (first paint), the editor views load on demand so the
	// boot chunk stays small
	let WorkspaceView = $state<typeof import('./views/workspace/WorkspaceView.svelte').default | null>(null);
	let SessionRoute = $state<typeof import('./views/SessionRoute.svelte').default | null>(null);

	// a view chunk can fail transiently: in dev Vite re-optimizes deps mid-session and serves 504s
	// for a beat, and in prod an auto-update swaps the hashed assets under a running window.
	// Retry before giving up, and never leave the route rendering nothing (that reads as a hang).
	let chunkError = $state(false);

	async function retryImport<T>(load: () => Promise<T>): Promise<T | null> {
		for (let attempt = 1; attempt <= 3; attempt++) {
			try {
				const mod = await load();
				chunkError = false;
				return mod;
			} catch (e) {
				console.error(`view chunk failed (attempt ${attempt}/3)`, e);
				if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt));
			}
		}
		chunkError = true;
		return null;
	}

	// the Refine card comes when one first opens: its code reaches the editors' own (formulas, comments, the source
	// editor), which the start screen read before it could paint
	let RefineCard = $state<typeof import('$lib/ai/refine/RefineCard.svelte').default | null>(null);
	$effect(() => {
		if (refineCard.current && !RefineCard) void import('$lib/ai/refine/RefineCard.svelte').then((mod) => (RefineCard = mod.default));
	});
	let RefinePreviewBar = $state<typeof import('$lib/ai/refine/RefinePreviewBar.svelte').default | null>(null);
	$effect(() => {
		if (refinePreview.current && !RefinePreviewBar)
			void import('$lib/ai/refine/RefinePreviewBar.svelte').then((mod) => (RefinePreviewBar = mod.default));
	});
	let ImageToLatexDialog = $state<typeof import('$lib/ai/imageToLatex/ui/ImageToLatexDialog.svelte').default | null>(null);
	$effect(() => {
		if (imageToLatexRequest.current && !ImageToLatexDialog)
			void import('$lib/ai/imageToLatex/ui/ImageToLatexDialog.svelte').then((mod) => (ImageToLatexDialog = mod.default));
	});

	// one in-flight load per view; cleared on failure so a later navigation can retry
	let workspaceLoad: Promise<void> | null = null;
	let sessionLoad: Promise<void> | null = null;
	function loadWorkspace() {
		return (workspaceLoad ??= retryImport(() => import('./views/workspace/WorkspaceView.svelte')).then((mod) => {
			if (mod) WorkspaceView = mod.default;
			else workspaceLoad = null;
		}));
	}
	function loadSession() {
		return (sessionLoad ??= retryImport(() => import('./views/SessionRoute.svelte')).then((mod) => {
			if (mod) SessionRoute = mod.default;
			else sessionLoad = null;
		}));
	}

	// covers reloads landing straight on a hash and any navigate() we didn't preload for
	$effect(() => {
		if (__WEB__)
			loadSession(); // the browser build has one route
		else if (route.path === '/workspace') loadWorkspace();
		else if (route.path === '/session') loadSession();
	});

	// index.html's bar has stood in for the first view
	$effect(() => {
		if (__WEB__ && (SessionRoute || chunkError)) document.getElementById('loading')?.remove();
	});

	// not during the launch itself: this is a DNS lookup, a TLS handshake and an HTTP round trip,
	// and nothing about it is worth putting in front of the document opening
	onMount(() => {
		if (__WEB__) return watchForNewDeploy(); // a web page updates by reloading; there is no installer to offer
		const t = setTimeout(async () => {
			const s = await loadSettings();
			// once per app SESSION, not per window: without this every new window would re-check
			// for updates (claim falls back to true in browser dev)
			const primary = (await nativeBridge()?.claimStartupTasks?.()) ?? true;
			if (!primary || !s.checkForUpdates) return;
			// a failed silent check stays silent; the manual Help-menu check surfaces errors
			if ((await checkForUpdate()) === 'update') updateModalOpen.current = true;
		}, 3000);
		return () => clearTimeout(t);
	});

	// a texpile:// link the OS handed over: join#CODE or theme/NAME. The renderer reads it, so main can
	// stay ignorant of the code format.
	onMount(() => {
		if (__WEB__) return;
		const t = setTimeout(() => sweepTempFolders(), 1500);
		return () => clearTimeout(t);
	});

	onMount(() => {
		const n = nativeBridge();
		if (!n?.onOpenLink) return;
		return n.onOpenLink((url) => {
			const theme = themeFromLink(url);
			if (theme) {
				openPreferencesAt('appearance');
				themeGallery.show(theme);
				return;
			}
			const target = targetFromJoinLink(url);
			if (!target) return;
			pendingJoin.current = target;
			const name = nameFromJoinLink(url);
			if (name) pendingJoinName.current = name;
			loadSession();
			navigate('/session');
		});
	});

	// OS "Open With" hands us a .tex via the main process; open its folder and activate the file.
	// A folder handed over at LAUNCH never comes through here: preload answers it synchronously and
	// src/main.ts adopts it before the first render (see openWorkspace).
	onMount(() => {
		const n = nativeBridge();
		if (!n?.onOpenPath) return;
		return n.onOpenPath((filePath) => {
			loadWorkspace(); // stream the workspace chunk while the folder scans
			void openFileInWindow(filePath);
		});
	});

	// "Open Folder in New Window" and the palette's workspace reload push a folder at a window that
	// is already running (the StartView-side auto-reopen is gone; it would misfire in new windows)
	onMount(() => {
		const n = nativeBridge();
		if (!n?.onOpenFolder) return;
		return n.onOpenFolder((root) => {
			loadWorkspace(); // stream the workspace chunk while the folder scans
			// the start screen's native Open Recent lands here: a deleted entry must not do nothing
			void openFolderInWindow(root).then((r) => (r === 'missing' ? warnMissingFolder(root) : undefined));
		});
	});

	// app-level so it works on the start screen too, not just inside a workspace
	$effect(() => registerCommands([{ id: 'window.new', run: () => openNewWindow() }]));

	import { Toast } from '@skeletonlabs/skeleton-svelte';
	import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from '@lucide/svelte';
	import { toaster } from '$lib/modals/toaster-svelte';
	import ConfirmHost from '$lib/modals/ConfirmHost.svelte';
	import TooltipHost from '$lib/components/TooltipHost.svelte';
	import ContextMenuHost from '$lib/menus/ContextMenuHost.svelte';
	import { refineCard } from '$lib/ai/refine/refineCardState.svelte';
	import { refinePreview } from '$lib/ai/refine/refinePreview.svelte';
	import { imageToLatexRequest } from '$lib/ai/imageToLatex/imageToLatexRequest';
	import MissingProgramDialog from '$lib/modals/window/missingProgram/MissingProgramDialog.svelte';
</script>

<Toast.Group {toaster}>
	{#snippet children(toast)}
		<Toast {toast}>
			<Toast.Message>
				<!-- the icon carries the kind; the words stay in the text colours, so no state colour has
				     to be legible as text, only as a glyph, which is what holds on a pastel theme -->
				<div class="flex items-start gap-2.5">
					{#if toast.type === 'success'}<CircleCheck class="text-success-ink mt-0.5 size-4 shrink-0" />
					{:else if toast.type === 'warning'}<TriangleAlert class="text-warning-ink mt-0.5 size-4 shrink-0" />
					{:else if toast.type === 'error'}<CircleAlert class="text-error-ink mt-0.5 size-4 shrink-0" />
					{:else if toast.type === 'loading'}<LoaderCircle class="text-muted mt-0.5 size-4 shrink-0 animate-spin" />
					{:else}<Info class="text-primary-ink mt-0.5 size-4 shrink-0" />{/if}
					<div class="min-w-0">
						<Toast.Title>{toast.title}</Toast.Title>
						<Toast.Description>{toast.description}</Toast.Description>
					</div>
				</div>
			</Toast.Message>
			{#if toast.action}
				<Toast.ActionTrigger>{toast.action.label}</Toast.ActionTrigger>
			{/if}
			<!-- a toast for work under way ends with it, or with its own action; closing it would only hide the work -->
			{#if toast.type !== 'loading'}<Toast.CloseTrigger />{/if}
		</Toast>
	{/snippet}
</Toast.Group>

<ConfirmHost />
<TooltipHost />
{#if RefineCard}<RefineCard />{/if}
{#if RefinePreviewBar}<RefinePreviewBar />{/if}
{#if ImageToLatexDialog && imageToLatexRequest.current}
	{#key imageToLatexRequest.current}<ImageToLatexDialog request={imageToLatexRequest.current} />{/key}
{/if}
<MissingProgramDialog />
<ContextMenuHost />

{#if __WEB__}
	<!-- the browser build is the join client and nothing else: no start screen, no local folder -->
	{#if SessionRoute}<SessionRoute />{:else if chunkError}<ErrorView status={500} />{/if}
{:else if route.path === '/'}
	<StartView />
{:else if route.path === '/workspace'}
	{#if WorkspaceView}<WorkspaceView />{:else if chunkError}<ErrorView status={500} />{:else}<WorkspaceSkeleton />{/if}
{:else if route.path === '/session'}
	{#if SessionRoute}<SessionRoute />{:else if chunkError}<ErrorView status={500} />{/if}
{:else}
	<ErrorView status={404} />
{/if}

{#if whatsNewEntries.length}
	<WhatsNewModal bind:open={whatsNewOpen.current} entries={whatsNewEntries} />
{/if}
<UpdateAvailableModal />

<style>
	/*
	 * Layout: a two-column grid, not Skeleton's flex row.
	 *
	 * Its row is `message | action | close` with the message on `flex: 1`, inside a 24rem card with
	 * 12px padding. A nowrap action button ("Check toolchain") and the close button take ~160px of
	 * that between them, leaving the text under 190px - so any description longer than a few words
	 * ragged-wrapped into a tall narrow column beside a button twice its width.
	 *
	 * The grid gives the message the full width (less the close button, which belongs in the corner
	 * regardless) and drops the action onto its own row beneath it. Toasts WITHOUT an action - very
	 * nearly all of them - keep exactly the shape they had, because the second row simply is not
	 * created. align-items:start rather than center, so the close button stays at the top corner of a
	 * message that runs to three lines instead of floating at its middle.
	 */
	:global([data-scope='toast'][data-part='root']) {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: start;
	}
	:global([data-scope='toast'][data-part='message']) {
		grid-column: 1;
		min-width: 0; /* a long path or command must wrap, not widen the card past its max */
	}
	:global([data-scope='toast'][data-part='close-trigger']) {
		grid-column: 2;
		grid-row: 1;
	}
	/* its own row, right-aligned under the close button: the action is a decision about the whole
	   message, so it reads better after it than wedged into the middle of it */
	:global([data-scope='toast'][data-part='action-trigger']) {
		grid-column: 1 / -1;
		justify-self: end;
	}

	/*
	 * Toasts default to transparent, so give them a solid surface.
	 *
	 * [data-type] carries no meaning here beyond WEIGHT: Skeleton paints success/warning/error toasts
	 * in solid `--color-{type}-500` from a three-attribute selector, which outranked a two-attribute
	 * one. Only the .dark override happened to beat it, so the same error toast was a neutral card in
	 * dark mode and a wall of red in light. Matching its specificity settles it in both.
	 */
	:global([data-scope='toast'][data-part='root'][data-type]) {
		background-color: var(--color-surface-50-950);
		border: var(--default-border-width) solid var(--color-surface-300-700);
		color: var(--color-surface-950-50);
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.22);
	}
	:global([data-scope='toast'][data-part='title']) {
		font-weight: 600;
	}
	:global([data-scope='toast'][data-part='description']) {
		color: var(--muted-text);
		overflow-wrap: anywhere; /* a path or command in the text must not widen the card */
	}
	/* neutralize the close button, Skeleton tints it by type by default */
	:global([data-scope='toast'][data-part='close-trigger']) {
		color: var(--muted-text) !important;
	}
</style>
