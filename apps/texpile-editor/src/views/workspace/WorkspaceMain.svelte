<script lang="ts">
	// The editor column: toolbar, editor/preview pair, and the bottom dock. Everything here reads
	// from the workspace's state objects rather than a long list of scalar props, which is what
	// makes this splittable at all - the state lives in lib/workspace/*.svelte.ts, not in the view.
	import { fileMode } from '$lib/workspace/fileMode.svelte';
	import EditorTopbar from './EditorTopbar.svelte';
	import EditorStripControls from './pane/EditorStripControls.svelte';
	import { hasViewToggle } from './pane/viewToggle';
	import EditorGroups from './groups/EditorGroups.svelte';
	import { livePaneProps } from './livePaneProps';
	import PreviewPane from '$lib/preview/PreviewPane.svelte';
	import PreviewPopout from '$lib/preview/PreviewPopout.svelte';
	import { onePane } from '$lib/workspace/onePane.svelte';
	import PaneSplitter from '$lib/components/pane/PaneSplitter.svelte';
	import TerminalDock from '$lib/terminal/TerminalDock.svelte';
	import { m } from '$lib/paraglide/messages';
	import { activeCompare, activeFilePath, setSuggesting, setViewing, workspaceRoot } from '$lib/workspace/workspaceStore';
	import { ensureName } from '$lib/identity/ownName.svelte';
	import { activeSuggestions, suggesting, viewing, viewOnly } from '$lib/comments/activeSuggestions.svelte';
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { inDemo } from '$lib/demo/inDemo';
	import { followBrowserPreview, typstLiveHere } from '$lib/collab/compile/browserPreview.svelte';
	import { browserCompile, guestCompilesHere } from '$lib/collab/compile/browserCompile.svelte';
	import { mirrorShowsHostPdf, mirrorShowsHostTypst } from '$lib/collab/mirror/hostPreview.svelte';
	import { typstPreviewPaused } from '$lib/languages/typst/preview/previewPause';
	import type { WorkspaceMainProps } from './workspaceMainProps';
	import { untrack } from 'svelte';
	import { versionSchemeOf } from '$lib/files/identity/versionUris';
	import { HISTORY_PANEL_WIDTH } from '$lib/workspace/paneGeometry';
	import { documentControls as controlsSlot, type DocumentControlsPart } from '$lib/preview/documentControls.svelte';
	import { watchViewingTyping } from '$lib/editor/viewingNote';
	import { ChevronLeft } from '@lucide/svelte';
	import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';

	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the pipelines are structural here
	type Any = any;

	let {
		doc,
		modes,
		layout = $bindable(),
		diff,
		parser,
		termDock = $bindable(),
		compiler,
		session,
		guest,
		kind,
		nameOnly,
		folderEmpty,
		dockShrunk,
		draft,
		typstPreviewHost,
		typstPreviewWanted,
		mainIsTypst,
		guestTypstOffered,
		mainUnset,
		onPickMain,
		panes,
		actions,
		commentsCtl,
		dockView = $bindable(),
		pdfPaneRef = $bindable()
	}: WorkspaceMainProps = $props();

	followBrowserPreview(() => layout.pdfPaneOpen);
	const compilesHere = $derived(session.isGuest && guestCompilesHere());
	const hostTypst = $derived(!guest && mirrorShowsHostTypst(typstPreviewWanted));
	const hostPreview = $derived(hostTypst || (!guest && mirrorShowsHostPdf()));
	const paneGuest = $derived(guest || hostPreview);
	const panePdf = $derived(guest ? session.guestPdf : hostPreview ? collabGuest.pdf : null);
	const paneTypstOffered = $derived(guest ? guestTypstOffered : hostTypst);
	let hostPreviewOpened = false;
	$effect(watchViewingTyping);
	$effect(() => {
		if (!hostPreview || hostPreviewOpened) return;
		hostPreviewOpened = true;
		untrack(() => layout.setPdfPaneOpen(true));
	});

	// One gate for every forward-sync entry point: the docked chip, the popped-out button, and
	// the context menu's "Show in preview/PDF". Guest: the open file must match what the host's
	// pane shows - a streamed Typst preview syncs .typ files, a pushed PDF syncs .tex ones (via
	// the host's SyncTeX data, which a shared project's server lacks). Host: same rule against the main file's engine; Typst syncs only
	// through the live preview (no SyncTeX in its PDFs), so a shell-compiled .typ gets no entry
	// points at all, and diff has no caret to sync.
	const canSync = $derived(
		guest
			? guestTypstOffered
				? kind === 'typ'
				: kind === 'tex' && (!collabGuest.cloud || !!collabGuest.pdfCopy.compiledHere)
			: (mainIsTypst ? kind === 'typ' && typstPreviewWanted : kind === 'tex') && !activeCompare.current
	);
	// Version History's panel takes room in the editor column (EditorPane draws it beside a comparison with a
	// copy); untracked, as making that room opens or shuts the preview, which would run this again
	$effect(() => {
		const compare = activeCompare.current;
		const width = compare && versionSchemeOf(compare) === 'history' ? HISTORY_PANEL_WIDTH : 0;
		untrack(() => layout.setEditorAside(width));
	});
	$effect(() => {
		if (activeFilePath.current) untrack(() => onePane.show('editor'));
	});
	const poppedOut = $derived(layout.pdfPopout && !onePane.on);
	function showPreview() {
		if (layout.pdfPopout) layout.setPdfPopout(false);
		else layout.setPdfPaneOpen(true);
	}
	const syncToCursor = $derived(canSync ? (actions.syncForward as () => void) : null);
	// a lone file has no project to hold the log, so the menus drop their Add comment entry
	const canComment = $derived(!fileMode.current);
	async function pickMode(mode: 'editing' | 'suggesting' | 'viewing') {
		if (viewOnly.current) return;
		const next = mode === 'suggesting';
		// a suggestion carries its author's name: git's, or one asked for now
		if (next && !session.isGuest && !(await ensureName(workspaceRoot.current))) return;
		void commentsCtl.suggestions.settle();
		suggesting.current = next;
		viewing.current = mode === 'viewing';
		const root = workspaceRoot.current;
		if (!root || session.isGuest) return;
		setSuggesting(root, next);
		setViewing(root, mode === 'viewing');
	}
	const beside = $derived(
		new Set<string>(
			[...panes.commentRanges.filter((r: Any) => !r.resolved), ...activeSuggestions.current]
				.map((r: Any) => r.id)
				.filter((id: string) => !panes.commentsNotVisible.has(id))
		)
	);
	const livePane = livePaneProps({
		get doc() {
			return doc;
		},
		get modes() {
			return modes;
		},
		get diff() {
			return diff;
		},
		get parser() {
			return parser;
		},
		get session() {
			return session;
		},
		get kind() {
			return kind;
		},
		get nameOnly() {
			return nameOnly;
		},
		get folderEmpty() {
			return folderEmpty;
		},
		get panes() {
			return panes;
		},
		get actions() {
			return actions;
		},
		get commentsCtl() {
			return commentsCtl;
		},
		get canSync() {
			return canSync;
		},
		// an editor reads this once as it opens, so its comment button and menus ask Viewing themselves
		get canComment() {
			return canComment && !mirrorStatus.noReview;
		},
		get pickMain() {
			return onPickMain;
		}
	});
	$effect(() => {
		controlsSlot.current = documentControls;
		return () => (controlsSlot.current = null);
	});
</script>

{#snippet documentControls(compact = false, part: DocumentControlsPart = 'all')}
	{#if part !== 'compile' && fileMode.current && hasViewToggle(livePane.loadedPath, livePane.kind, guest)}
		<!-- a lone file has no tab strip, so its editor's own controls come up here rather than keep a bar of their own -->
		<div class="mr-2 flex items-center">
			<EditorStripControls
				loadedPath={livePane.loadedPath}
				kind={livePane.kind}
				viewMode={livePane.viewMode}
				encodingIssue={livePane.encodingIssue}
				conflicted={livePane.conflicted}
				{guest}
				parked={false}
				onSetViewMode={livePane.onSetViewMode}
				{compact}
			/>
		</div>
	{/if}
	<EditorTopbar
		loadedPath={doc.path}
		{guest}
		terminalAvailable={termDock.available}
		compiling={compilesHere ? browserCompile.compiling : compiler.compiling}
		browserProgress={compilesHere ? browserCompile.progress : undefined}
		typstPreviewWanted={typstPreviewWanted || typstLiveHere()}
		{guestTypstOffered}
		pdfPaneOpen={layout.pdfPaneOpen || onePane.on}
		draftPaused={draft.paused}
		typstPaused={typstPreviewPaused.current}
		onPauseTypst={actions.pauseTypstPreview}
		onResumeTypst={actions.resumeTypstPreview}
		onStopCompile={compilesHere ? actions.requestCompileStop : compiler.stopCompile}
		onPauseDraft={actions.pauseDraft}
		onResumeDraft={actions.resumeDraft}
		onCompile={compilesHere ? actions.requestCompile : compiler.runCompile}
		commandPending={panes.commandPending}
		onRequestCompile={collabGuest.cloud || inDemo ? undefined : actions.requestCompile}
		hostCompiling={session.isGuest && collabGuest.hostCompiling && collabGuest.hostOnline}
		guestCompilesHere={compilesHere}
		onRequestCompileStop={actions.requestCompileStop}
		onConfigureCompile={actions.openCompileModal}
		onCompileFromScratch={compiler.runCompileFromScratch}
		onCleanAux={compiler.runCleanAux}
		latexmkActionsAvailable={inDemo || compiler.latexmkActionsAvailable}
		onShowOutput={() => void compiler.revealOutput()}
		outputAvailable={compiler.hasOutput}
		onShowProblems={actions.showProblems}
		commentCount={panes.comments.filter((t: Any) => !t.resolved && !panes.commentGhosts.has(t.id)).length}
		onShowComments={actions.showComments}
		onShowAgent={termDock.available ? actions.showAgent : undefined}
		editModeName={viewing.current ? 'viewing' : suggesting.current ? 'suggesting' : 'editing'}
		onPickMode={canComment && (!session.isGuest || collabGuest.canSuggest || viewOnly.current || inDemo) ? pickMode : undefined}
		onTogglePdf={layout.togglePdfPane}
		onSyncToCursor={layout.pdfPopout && !mainUnset ? syncToCursor : null}
		syncTargetsPreview={guest ? guestTypstOffered : typstPreviewWanted}
		{compact}
		{part}
	/>
{/snippet}

<main
	class="grid min-h-0 min-w-0 flex-1"
	inert={onePane.shown === 'files'}
	style="grid-template-columns: minmax(0, 1fr) auto auto; grid-template-rows: auto minmax(0, 1fr) auto auto"
>
	<!-- editor column (toolbar + content) with the PDF pane beside it, so the PDF skips the
	     toolbar while the header (Compile) stays above it. the wrapper is display:contents so
	     editor/splitter/preview place themselves on main's grid -->
	<div class="contents">
		<!-- stays laid out under the pane that covers it, so its place is kept -->
		<div class="contents" inert={onePane.shown === 'pdf'}>
			<EditorGroups live={livePane} host={actions.groupHost} />
		</div>
		{#if !fileMode.current && layout.pdfPaneOpen && !poppedOut}
			<PreviewPane
				width={layout.pdfPaneWidth}
				{dockShrunk}
				guest={paneGuest}
				guestPdf={panePdf}
				pdfFilename={compiler.pdfFilename}
				{draft}
				{typstPreviewHost}
				{typstPreviewWanted}
				guestTypstOffered={paneTypstOffered}
				{mainUnset}
				{onPickMain}
				onSyncToCursor={syncToCursor}
				covering={onePane.on}
				onPopout={onePane.on ? null : () => layout.setPdfPopout(true)}
				onClose={onePane.on ? null : () => layout.setPdfPaneOpen(false)}
				paneDragging={layout.paneDragging}
				bind:pdfPaneRef
				onStartResize={layout.startPdfResize}
				onResizeByKey={layout.resizePdfByKey}
				onPageClick={actions.onPdfDoubleClick}
				onInverseSync={actions.onInverseSync}
				onSettled={actions.onPreviewSettled}
				onDiagnostics={actions.onPreviewDiagnostics}
				slides={layout.pdfSlides}
			/>
		{:else if !fileMode.current && !onePane.on && (termDock.available || guest || layout.pdfPopout)}
			<!-- the pane is gone but its divider stays, on the editor's right edge.

			     It spans every row so the rule reaches the bottom of the window: with the preview shut
			     the dock stops at the editor column (see dockShrunk), and a rail that stopped at the
			     editor would leave a notch beside it. -->
			<!-- resizable while shut on purpose: dragging it back into the window is the other half of
			     the drag-to-close gesture, so the rail has to accept the same drag the real divider
			     does. PaneLayout measures from the edge in this state. -->
			<PaneSplitter
				resizable
				resizeLabel={m.wsview_resize_pdf_preview_aria()}
				onStartResize={layout.startPdfResize}
				onResizeByKey={layout.resizePdfByKey}
				bottomInset={termDock.shrink || !termDock.visible ? 0 : termDock.height}
				toggle={{ icon: ChevronLeft, onclick: showPreview, label: m.wsview_show_preview(), hang: 'left' }}
				class="z-30"
				style="grid-column: 3; grid-row: 2 / -1"
			/>
		{/if}
		{#if layout.pdfPaneOpen && poppedOut}
			<PreviewPopout
				guest={paneGuest}
				guestPdf={panePdf}
				guestTypstOffered={paneTypstOffered}
				{mainUnset}
				{onPickMain}
				pdfFilename={compiler.pdfFilename}
				{draft}
				{typstPreviewHost}
				{typstPreviewWanted}
				onPdfRef={(r) => (pdfPaneRef = r)}
				onClosed={() => layout.setPdfPopout(false)}
				onPageClick={actions.onPdfDoubleClick}
				onInverseSync={actions.onInverseSync}
				onSettled={actions.onPreviewSettled}
				onDiagnostics={actions.onPreviewDiagnostics}
			/>
		{/if}
	</div>

	{#if termDock.mounted && (termDock.available || guest)}
		<TerminalDock
			terminalEnabled={termDock.available}
			visible={termDock.visible}
			height={termDock.height}
			shrink={termDock.shrink}
			{dockShrunk}
			cwd={panes.cwd}
			pdfPaneOpen={layout.pdfPaneOpen && !layout.pdfPopout}
			bind:view={dockView}
			bind:dock={termDock.dock}
			onStartResize={termDock.startResize}
			onResizeByKey={termDock.resizeByKey}
			onToggleShrink={actions.toggleTerminalShrink}
			onClose={actions.toggleTerminal}
			onProblemJump={actions.openFileAt}
			comments={panes.comments.filter((t: Any) => !panes.commentGhosts.has(t.id))}
			commentFile={panes.commentFile}
			commentsOrphaned={panes.commentsOrphaned}
			commentsWeak={panes.commentsWeak}
			commentsNotVisible={panes.commentsNotVisible}
			commentFilesPresent={panes.commentFilesPresent}
			commentSelected={panes.commentSelected}
			onCommentOpen={actions.openComment}
			onCommentReply={actions.replyToComment}
			onCommentResolve={actions.resolveComment}
			onCommentEditMessage={actions.editCommentMessage}
			onCommentDeleteMessage={actions.deleteCommentMessage}
			commentBeside={beside}
			onCommentAttach={actions.attachCommentToSelection}
		/>
	{/if}

	{#if (termDock.available || guest) && !termDock.visible}
		<!-- the dock's divider, left behind at the foot of the window when the dock is put away, so
		     dragging it back up reopens it. Outside the `mounted` gate above on purpose: the rail is
		     the way in, and it has to be there before the dock has ever been built.

		     It draws no line: a rule along the foot of the window, where no other edge has one, read
		     as a stray border. The grab zone still lights up under the pointer. -->
		<!-- eslint-disable-next-line svelte/valid-compile -->
		<div class="relative z-20 h-px shrink-0" style="grid-row: 4; grid-column: {dockShrunk ? '1' : '1 / -1'}">
			<!-- the grab zone overhangs its row by 3px, upwards only: below it is the window's edge,
			     and 3px past that was scrollable overflow the editors' focus scroll could take up,
			     shifting the whole workspace by that much -->
			<div
				class="hover:bg-primary-wash active:bg-primary-flood absolute inset-x-0 -top-[3px] bottom-0 cursor-row-resize transition-colors"
				onmousedown={termDock.startResize}
				onkeydown={termDock.resizeByKey}
				role="separator"
				aria-orientation="horizontal"
				aria-label={m.wsview_resize_terminal_aria()}
				tabindex="0"
			></div>
		</div>
	{/if}
</main>
