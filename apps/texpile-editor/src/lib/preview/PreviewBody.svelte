<script lang="ts">
	// The preview pane's BODY: the header strip and the five-way cascade (guest streamed Typst
	// preview, guest pushed PDF, local Typst preview, live draft, compiled PDF). Extracted from
	// PreviewPane so the same component can render docked in the workspace grid or portalled into
	// the popped-out preview window (PreviewPopout) - the pane chrome (splitter, divider chips)
	// stays with the docked pane, which is the only place it means anything.
	import { browserCompile, guestCompilesHere, mainOfProject } from '$lib/collab/compile/browserCompile.svelte';
	import CompileStatus from './waiting/CompileStatus.svelte';
	import CompileWaiting from './waiting/CompileWaiting.svelte';
	import PDFViewer from './PDFViewer.svelte';
	import PreviewHeader from './PreviewHeader.svelte';
	import { documentControls } from './documentControls.svelte';
	import { ControlsFit } from './controlsFit.svelte';
	import { untrack } from 'svelte';
	import type DraftView from '$lib/draft/DraftView.svelte';
	import type { DraftController } from '$lib/draft/draftController.svelte';
	import type TypstPreview from '$lib/languages/typst/preview/TypstPreview.svelte';
	import type TypstPreviewRemote from '$lib/languages/typst/preview/TypstPreviewRemote.svelte';
	import { onePane } from '$lib/workspace/onePane.svelte';
	import { latexLiveMode } from '$lib/workspace/projectConfigSync.svelte';
	import { collabGuest } from '$lib/collab/guestStore.svelte';
	import { m } from '$lib/paraglide/messages';

	// DraftView drags in opentype.js; draft mode is opt-in, so it loads only when first shown
	let DraftViewComp = $state<typeof DraftView | null>(null);
	$effect(() => {
		if (!guest && latexLiveMode() && !DraftViewComp) {
			import('$lib/draft/DraftView.svelte').then(
				(mod) => (DraftViewComp = mod.default),
				(e) => console.error('Failed to load draft view chunk:', e)
			);
		}
	});

	// The Typst preview carries a ~1.2MB wasm renderer; a LaTeX project must never pay for it, so
	// the chunk is fetched only once a preview has actually been started.
	let TypstPreviewComp = $state<typeof TypstPreview | null>(null);
	$effect(() => {
		if (typstPreviewWanted && !TypstPreviewComp) {
			import('$lib/languages/typst/preview/TypstPreview.svelte').then(
				(mod) => (TypstPreviewComp = mod.default),
				(e) => console.error('Failed to load Typst preview chunk:', e)
			);
		}
	});

	// the guest counterpart: the host's preview streamed over the session, loaded just as lazily
	let TypstPreviewRemoteComp = $state<typeof TypstPreviewRemote | null>(null);
	$effect(() => {
		if (guest && guestTypstOffered && !TypstPreviewRemoteComp) {
			import('$lib/languages/typst/preview/TypstPreviewRemote.svelte').then(
				(mod) => (TypstPreviewRemoteComp = mod.default),
				(e) => console.error('Failed to load remote Typst preview chunk:', e)
			);
		}
	});

	type Props = {
		guest: boolean;
		guestPdf: ArrayBuffer | null;
		/** the host streams its live Typst preview; show that instead of the pushed PDF */
		guestTypstOffered: boolean;
		/** no main file in a folder that has candidates: the pane shows the picker */
		mainUnset: boolean;
		/** open the set-main-file prompt */
		onPickMain: () => void;
		pdfFilename: string;
		draft: DraftController;
		/** `host:port` of a running Typst preview, or null while one is still starting */
		typstPreviewHost: string | null;
		/** a Typst preview is what this pane is FOR, even before it has an address */
		typstPreviewWanted: boolean;
		/** a splitter is being dragged; the frame holds its size rather than reflowing every frame */
		paneDragging: boolean;
		/** move the preview into its own OS window; null (the popped-out body) hides the button */
		onPopout?: (() => void) | null;
		/** hide the docked pane */
		onClose?: (() => void) | null;
		/** the docked pane, sitting beside the editor column: its bar stands in for a tab strip and
		 *  takes that band and height. The popped-out window has no column beside it, so its bar is
		 *  an ordinary toolbar, like ProseMirror's and CodeMirror's. */
		docked?: boolean;
		/**
		 * Callback refs rather than bindables: the popout mounts this component imperatively
		 * (svelte's mount()), where bind: does not exist. The docked pane adapts them back onto its
		 * own bindable props.
		 */
		onPdfRef?: (
			ref: { scrollToPosition: (page: number, x: number, y: number, w?: number, h?: number, view?: number) => void } | undefined
		) => void;
		onPageClick: (page: number, x: number, y: number, selectText?: string, view?: number) => void;
		onInverseSync: (file: string, line: number, selectText?: string) => void;
		onSettled: () => void;
		/** the finished compile's log path, for the Problems panel */
		onDiagnostics: (logPath: string) => void;
	};
	let {
		guest,
		guestPdf,
		guestTypstOffered,
		mainUnset,
		onPickMain,
		pdfFilename,
		draft,
		typstPreviewHost,
		typstPreviewWanted,
		paneDragging,
		onPopout = null,
		onClose = null,
		docked = false,
		onPdfRef,
		onPageClick,
		onInverseSync,
		onSettled,
		onDiagnostics
	}: Props = $props();

	/** what this pane is showing. Derived ONCE: the header below is hidden for the bodies that
	 *  carry their own bar, and a branch chain that disagreed with that test would either double the
	 *  bar or drop the popout entirely. */
	const body = $derived(
		guest
			? guestTypstOffered
				? 'typst-remote'
				: guestPdf
					? 'pdf'
					: 'waiting'
			: mainUnset
				? 'no-main'
				: typstPreviewWanted
					? 'typst'
					: latexLiveMode()
						? 'draft'
						: 'pdf'
	);
	/** what the bar calls this pane; live mode is a different thing from a compiled PDF */
	const previewLabel = $derived(!guest && latexLiveMode() ? m.wsview_live_preview_label() : m.wsview_pdf_preview_label());
	const fit = new ControlsFit();
	/** docked, every body's bar starts with the project's controls and stands where a tab strip would */
	const controls = $derived(docked && documentControls.current ? barControls : undefined);
	const strip = $derived(docked);
	/** the browser compiles while its last PDF stays on the pane, so the bar says how far it is */
	const statusInBar = $derived(!!controls && body === 'pdf' && guest && browserCompile.progress.started.length > 0);
	$effect(() => {
		if (statusInBar) return () => fit.measureAgain();
	});
	// counted once the bar is on screen: a preview still loading leaves the controls where they were
	$effect(() => {
		if (!controls || !fit.shown) return;
		untrack(() => documentControls.previewBars++);
		return () => untrack(() => documentControls.previewBars--);
	});
	$effect(() => {
		if (!controls || !fit.shown || !fit.restInBar) return;
		untrack(() => documentControls.restBars++);
		return () => untrack(() => documentControls.restBars--);
	});
	/** the PDF bar carries the label and the popout itself; Typst brings its own */
	const ownsItsBar = $derived(body === 'pdf' || body === 'typst' || body === 'typst-remote' || body === 'draft');

	// both PDF lanes (guest pushed, local compiled) are the same viewer; whichever is mounted
	// is the one sync results scroll
	let pdfViewer = $state<
		{ scrollToPosition: (page: number, x: number, y: number, w?: number, h?: number, view?: number) => void } | undefined
	>();
	$effect(() => {
		onPdfRef?.(pdfViewer);
		return () => onPdfRef?.(undefined);
	});
	// the controller patches through this instance; registered here, where it mounts
	let draftView = $state<DraftView | null>(null);
	$effect(() => {
		draft.view = draftView;
		return () => {
			draft.view = null;
		};
	});
</script>

{#snippet barControls()}
	<div class="flex shrink-0 items-center gap-2 @max-[20rem]:gap-0.5" {@attach fit.watch}>
		{@render documentControls.current?.(false, 'compile')}
		{#if statusInBar}<CompileStatus progress={browserCompile.progress} />{/if}
		{#if fit.restInBar && !(statusInBar && onePane.on)}{@render documentControls.current?.(false, 'rest')}{/if}
	</div>
{/snippet}

<div class="relative flex h-full w-full flex-col">
	{#if !ownsItsBar}
		<PreviewHeader label={previewLabel} {controls} {onPopout} {onClose} asTabStrip={strip} />
	{/if}
	<div class="min-h-0 flex-1">
		{#if body === 'typst-remote'}
			<!-- a streamed Typst preview outranks the pushed PDF for the same reason the local
			     preview outranks the compiled file: same document, and it is ahead of it -->
			{#if TypstPreviewRemoteComp}
				<TypstPreviewRemoteComp {paneDragging} {onPopout} {onClose} asTabStrip={strip} {controls} />
			{/if}
		{:else if body === 'pdf' && guest}
			<!-- the host pushes its compiled PDF over the session; no local compile/synctex -->
			<PDFViewer
				bind:this={pdfViewer}
				src={guestPdf ?? undefined}
				filename={m.wsview_pdf_preview_label()}
				saveName={collabGuest.pdfName}
				label={m.wsview_pdf_preview_label()}
				{onPopout}
				{onClose}
				{onPageClick}
				placement={docked ? 'pane' : 'window'}
				{controls}
				pagesHidden={statusInBar}
			/>
		{:else if body === 'waiting'}
			{#if browserCompile.progress.started.length}
				<div class="flex h-full overflow-auto p-5">
					<CompileWaiting progress={browserCompile.progress} mainFile={mainOfProject() ?? ''} />
				</div>
			{:else}
				<div class="text-muted flex h-full items-center justify-center p-6 text-center text-sm">
					{guestCompilesHere() ? m.session_pdf_waiting_here() : m.session_pdf_waiting()}
				</div>
			{/if}
		{:else if body === 'no-main'}
			<!-- No main file: EVERY body this pane could show is wrong - the Typst preview and the
			     draft engine have no document (both are pinned to the main), and the PDF viewer
			     would show whatever the last main compiled, which the user just walked away from.
			     One message for all four lanes, carrying the fix. -->
			<div class="flex h-full items-center justify-center p-6">
				<div class="max-w-sm text-center">
					<p class="text-muted text-sm">{m.wsview_pane_no_main()}</p>
					<button class="btn btn-sm preset-filled-primary-500 mt-3" onclick={onPickMain}>
						{m.wsview_pane_pick_main()}
					</button>
				</div>
			</div>
		{:else if body === 'typst'}
			<!-- tinymist's document stream, rendered in-pane. Takes precedence over the compiled PDF:
			     it is the same document and it is ahead of it, since it needs no save. Rendered on
			     `wanted` rather than on the host so the PDF never flashes up while it starts. -->
			{#if TypstPreviewComp}
				<TypstPreviewComp host={typstPreviewHost} {paneDragging} {onPopout} {onClose} asTabStrip={strip} {controls} />
			{/if}
		{:else if body === 'draft'}
			{#if DraftViewComp}
				<!-- another main file or folder is another document: the old one's pages and teleports go with its view -->
				{#key `${draft.root}\n${draft.mainRel}`}
					<DraftViewComp
						bind:this={draftView}
						asTabStrip={strip}
						{onPopout}
						{onClose}
						{controls}
						root={draft.root}
						mainFile={draft.mainRel}
						trigger={draft.trigger}
						quietTrigger={draft.quietTrigger}
						{onInverseSync}
						{onSettled}
						{onDiagnostics}
						settleEdits={() => draft.settleForSave()}
						paused={draft.paused}
					/>
				{/key}
			{/if}
		{:else}
			<PDFViewer
				bind:this={pdfViewer}
				filename={pdfFilename}
				label={previewLabel}
				{onPopout}
				{onClose}
				{onPageClick}
				placement={docked ? 'pane' : 'window'}
				{controls}
			/>
		{/if}
	</div>
</div>
