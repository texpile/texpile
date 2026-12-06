<script lang="ts">
	import { motionMs } from '$lib/motion';
	// Shows the engine's output on screen: the compile's pages, and the pages a teleport ships while typing. The
	// caches, painting and the compile and teleport lifecycles live in the session pieces (draftSession and what
	// it composes). This file is the view shell.
	import { tip } from '$lib/components/tooltip.svelte';
	import { untrack, type Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { ZoomIn, ZoomOut, MoveHorizontal, ChevronUp, ChevronDown, Crosshair, Download } from '@lucide/svelte';
	import PreviewPaneButtons from '$lib/preview/PreviewPaneButtons.svelte';
	import PreviewToolbar, { type PreviewToolbarPlace } from '$lib/preview/PreviewToolbar.svelte';
	import PageField from '$lib/preview/zoom/PageField.svelte';
	import ColorVisionMenu from '$lib/preview/colorVision/ColorVisionMenu.svelte';
	import ColorVisionFilter from '$lib/preview/colorVision/ColorVisionFilter.svelte';
	import { resizeCover } from '$lib/resizing/resizeCover';
	import InvertColorsItem from '$lib/preview/invertColors/InvertColorsItem.svelte';
	import { pagesInverted } from '$lib/preview/invertColors/pagesInverted';
	import { wheelZoomFactor } from '$lib/preview/zoom/wheelZoom';
	import ProgressLine from '$lib/components/progress/ProgressLine.svelte';
	import DraftWaiting from './waiting/DraftWaiting.svelte';
	import { DraftSession } from './draftSession.svelte';
	import type { TeleportOutcome } from './draftTeleport.svelte';
	import { openToolchainPrefs } from '$lib/stores/dialogStore';
	import { askForProgram } from '$lib/modals/window/missingProgram/missingProgram.svelte';
	import { m } from '$lib/paraglide/messages';

	type Props = {
		root: string;
		mainFile: string;
		/** bump to trigger a recompile (e.g. on save / compile press). */
		trigger: number;
		/** bump for a QUIET recompile: the page holds, no "Compiling…" announcement -- for
		 * boundary-line edits (comments, labels) whose render is expected unchanged. */
		quietTrigger?: number;
		/** SyncTeX inverse: a double-click on a page resolved to a source location. */
		onInverseSync?: (file: string, line: number, selectText?: string) => void;
		/** a compile landed: the editor re-evaluates any edits typed while it ran. */
		onSettled?: () => void;
		/** a compile landed: its log is at this path, for the Problems panel to parse. */
		onDiagnostics?: (logPath: string) => void;
		/** Save PDF: the buffer on disk and no debounced pass pending, before its own full pass. */
		settleEdits?: () => Promise<void>;
		/** the preview is paused and its engine stopped; a pass it still runs stops the engine again */
		paused?: boolean;
		/** docked in the pane, where this row stands in for a tab strip; false in the popped-out window */
		asTabStrip?: boolean;
		/** move the preview into its own window; null in the popped-out body, which needs no button */
		onPopout?: (() => void) | null;
		/** hide the docked pane */
		onClose?: (() => void) | null;
		/** the project's controls, at the start of the bar as on the PDF's; the status then gives way first */
		controls?: Snippet;
	};
	let {
		root,
		mainFile,
		trigger,
		quietTrigger = 0,
		onInverseSync,
		onSettled,
		onDiagnostics,
		settleEdits,
		paused = false,
		asTabStrip = true,
		onPopout = null,
		onClose = null,
		controls
	}: Props = $props();

	const ctrl = new DraftSession({
		root: () => root,
		mainFile: () => mainFile,
		onInverseSync: () => onInverseSync,
		onSettled: () => onSettled,
		onDiagnostics: () => onDiagnostics,
		settleEdits: () => settleEdits,
		paused: () => paused
	});
	const vp = ctrl.vp;
	const compiler = ctrl.compiler;

	/** an edit: the engine typesets from the last point before it and the changed pages replace the shown ones */
	export function teleportEdit(file: string, text: string): Promise<TeleportOutcome> {
		return ctrl.teleport.edit(file, text);
	}
	/** the caret rests in a paragraph: an engine reads on to it, so the first key typed there shows at once */
	export function stageAt(file: string, text: string, line: number): void {
		ctrl.teleport.stage(file, text, line);
	}
	/** forward sync: scroll + flash the box synctex reported for a source line. */
	export function syncTo(pageNo: number, hBp: number, vBp: number, wBp: number, hgtBp: number) {
		ctrl.syncTo(pageNo, hBp, vBp, wBp, hgtBp);
	}

	// recompile whenever `trigger` changes (and once on mount). untrack the compile call:
	// compile() reads and writes $state, so without untrack this effect would take those as
	// dependencies and re-run itself into an infinite loop.
	$effect(() => {
		const t = trigger;
		untrack(() => void compiler.compile('trigger:' + t));
	});
	// quiet passes (boundary-line edits): same compile, no announcement. 0 = never bumped,
	// so this never duplicates the mount compile above.
	$effect(() => {
		const t = quietTrigger;
		if (t > 0) untrack(() => void compiler.compile('quiet:' + t));
	});
	// react to zoom changes (from buttons, wheel, or a fit-to-width): instant CSS resize +
	// debounced crisp re-render
	$effect(() => {
		void vp.zoom;
		if (!ctrl.pages.length) return;
		untrack(() => vp.onZoomChanged());
	});
	// re-fit when the pane resizes, until the user takes manual control
	$effect(() => {
		void vp.containerW;
		if (vp.fitMode) untrack(() => vp.fitToWidth());
	});
	// ctrl/cmd + wheel zooms; a plain wheel scrolls. The listener must be non-passive for
	// preventDefault to take, so attach it by hand once the scroller is bound.
	$effect(() => {
		const el = vp.scroller;
		if (!el) return;
		function onWheel(e: WheelEvent) {
			if (!(e.ctrlKey || e.metaKey)) return;
			e.preventDefault();
			untrack(() => vp.zoomAt(vp.zoom * wheelZoomFactor(e), e.clientX, e.clientY));
		}
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});
	$effect(() => ctrl.teleport.attach());
</script>

<div class="flex h-full w-full flex-col bg-(--pdf-page-area-bg)">
	<!-- in the "..." it would be a line of text among actions: it gives way instead, unless it is a problem -->
	{#snippet status(place: PreviewToolbarPlace = 'bar')}
		{#if place === 'bar'}
			{#if compiler.error}
				<span class="text-error-ink shrink-0 text-sm">{m.draft_preview_error_label()}</span>
			{:else}
				<span class="truncate text-sm">{compiler.status}</span>
			{/if}
		{/if}
	{/snippet}
	{#snippet pages()}
		<PageField page={vp.curPage} total={ctrl.pages.length} label={m.draft_toolbar_page_aria()} ongo={(n) => vp.goToPage(n)} />
		<button
			onclick={() => vp.goToPage(vp.curPage - 1)}
			disabled={vp.curPage <= 1}
			use:tip={m.draft_toolbar_prev_page()}
			aria-label={m.draft_toolbar_prev_page()}
		>
			<ChevronUp size={16} />
		</button>
		<button
			onclick={() => vp.goToPage(vp.curPage + 1)}
			disabled={vp.curPage >= ctrl.pages.length}
			use:tip={m.draft_toolbar_next_page()}
			aria-label={m.draft_toolbar_next_page()}
		>
			<ChevronDown size={16} />
		</button>
	{/snippet}
	{#snippet zoom()}
		<button
			onclick={() => vp.zoomOut()}
			disabled={!ctrl.pages.length}
			use:tip={m.draft_toolbar_zoom_out()}
			aria-label={m.draft_toolbar_zoom_out()}
		>
			<ZoomOut size={16} />
		</button>
		<button class="wide" onclick={() => vp.actualSize()} disabled={!ctrl.pages.length} use:tip={m.draft_toolbar_actual_size()}>
			{Math.round(vp.zoom * 100)}%
		</button>
		<button
			onclick={() => vp.zoomIn()}
			disabled={!ctrl.pages.length}
			use:tip={m.draft_toolbar_zoom_in()}
			aria-label={m.draft_toolbar_zoom_in()}
		>
			<ZoomIn size={16} />
		</button>
		<button
			aria-pressed={vp.fitMode}
			onclick={() => vp.fitWidthBtn()}
			disabled={!ctrl.pages.length}
			use:tip={m.draft_toolbar_fit_width()}
			aria-label={m.draft_toolbar_fit_width()}
		>
			<MoveHorizontal size={16} />
		</button>
	{/snippet}
	{#snippet follow()}
		<button
			aria-pressed={vp.followEdits}
			onclick={() => (vp.followEdits = !vp.followEdits)}
			disabled={!ctrl.pages.length}
			use:tip={vp.followEdits ? m.draft_toolbar_follow_edits_on() : m.draft_toolbar_follow_edits_off()}
			aria-label={m.draft_toolbar_follow_edits_aria()}
		>
			<Crosshair size={16} />
		</button>
	{/snippet}
	{#snippet save(place: PreviewToolbarPlace)}
		<button
			class:menu-item={place === 'menu'}
			onclick={() => ctrl.savePdf()}
			disabled={!ctrl.pages.length || ctrl.savingPdf}
			use:tip={m.draft_toolbar_save_pdf()}
			aria-label={m.draft_toolbar_save_pdf()}
		>
			<Download size={16} />
			{#if place === 'menu'}{m.draft_toolbar_save_pdf()}{/if}
		</button>
	{/snippet}
	{#snippet invert(place: PreviewToolbarPlace)}
		<InvertColorsItem {place} />
	{/snippet}
	{#snippet vision(place: PreviewToolbarPlace)}
		<ColorVisionMenu {place} />
	{/snippet}
	{#snippet popout()}
		{#if onPopout}<PreviewPaneButtons {onPopout} {onClose} />{/if}
	{/snippet}
	<!-- the same row as the PDF viewer's, with the engine status where the file name would be -->
	<PreviewToolbar
		leading={controls ?? status}
		leadIsControls={!!controls}
		trailing={onPopout ? popout : undefined}
		{asTabStrip}
		groups={[
			...(controls ? [{ id: 'status', pinned: !!compiler.error, foldsFirst: true, render: status }] : []),
			...(ctrl.pages.length ? [{ id: 'pages', render: pages }] : []),
			{ id: 'zoom', render: zoom },
			{ id: 'follow', render: follow },
			{ id: 'invert', inMenu: true, render: invert },
			{ id: 'vision', inMenu: true, render: vision },
			{ id: 'save', inMenu: true, render: save }
		]}
	/>
	<ProgressLine active={compiler.compiling && !compiler.quiet} label={compiler.status} />
	{#if compiler.installing && ctrl.pages.length}
		<!-- with no pages yet the list in the pane names the install -->
		<p class="text-muted m-3 shrink-0 text-center text-sm">{m.draft_status_installing({ file: compiler.installing })}</p>
	{/if}
	{#if compiler.missingTool}
		<div class="text-error-ink bg-surface-50-950 rounded-container m-3 flex shrink-0 items-center gap-3 p-3 text-xs">
			<span class="min-w-0 flex-1">{compiler.error}</span>
			<button
				class="btn btn-sm preset-tonal shrink-0"
				onclick={() => compiler.missingTool && !askForProgram(compiler.missingTool) && openToolchainPrefs()}
				>{m.compile_tool_missing_action()}</button
			>
		</div>
	{:else if compiler.error}
		<!-- Now a single line in the normal case (the log tail moved to Problems), but the cap stays
		     as a backstop: `error` can also be a thrown exception's message, and overflow-auto cannot
		     scroll a box that is free to grow. Without a height constraint this took its full content
		     height and the flex-1 scroller below it got whatever was left. -->
		<pre
			class="text-error-ink bg-surface-50-950 rounded-container m-3 max-h-40 shrink-0 [scrollbar-gutter:stable] overflow-auto p-3 text-xs whitespace-pre-wrap">{compiler.error}</pre>
	{/if}
	<div class="relative flex min-h-0 flex-1 flex-col" data-resize-cover={m.wsview_live_preview_label()} {@attach resizeCover}>
		<ColorVisionFilter class="flex min-h-0 flex-1 flex-col">
			<div
				bind:this={vp.scroller}
				bind:clientWidth={vp.containerW}
				onscroll={() => vp.onScroll()}
				class="flex flex-1 [scrollbar-gutter:stable] flex-col items-center-safe gap-4 overflow-auto p-5"
			>
				{#each ctrl.pages as p (p.n)}
					<div class="relative rounded-[2px] shadow-(--page-shadow)">
						<canvas
							bind:this={ctrl.canvasEls[p.n - 1]}
							class:invert-94={pagesInverted()}
							class:hue-rotate-180={pagesInverted()}
							ondblclick={(e) => ctrl.onCanvasDblClick(p.n, e)}
						></canvas>
						{#if vp.editBand && vp.editBand.page === p.n}
							<!-- the lines the edit changed; fades shortly after typing stops -->
							<div
								class="rounded-base bg-draft-band/30 pointer-events-none absolute"
								transition:fade={{ duration: motionMs('slow') }}
								style="left:{(ctrl.paper.mx + vp.editBand.colL) * vp.dispScale}px; top:{(ctrl.paper.my + vp.editBand.top - 2) *
									vp.dispScale}px; width:{(vp.editBand.colR - vp.editBand.colL) * vp.dispScale}px; height:{(vp.editBand.bottom -
									vp.editBand.top +
									4) *
									vp.dispScale}px"
							></div>
						{/if}
						{#if vp.clickMark && vp.clickMark.page === p.n}
							<!-- where the sync double-click landed -->
							<div
								class="pointer-events-none absolute"
								transition:fade={{ duration: motionMs() }}
								style="left:{vp.clickMark.x * vp.dispScale}px; top:{vp.clickMark.y * vp.dispScale}px"
							>
								<span class="border-primary-500 absolute size-6 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2"
								></span>
								<span class="bg-primary-500 absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"></span>
							</div>
						{/if}
					</div>
				{/each}
			</div>
		</ColorVisionFilter>
		{#if !ctrl.pages.length && compiler.progress.started.length}
			<!-- outside the scroller, whose scrollbar gutter puts a child left of the pane's middle -->
			<div class="absolute inset-0 flex overflow-auto p-5">
				<DraftWaiting progress={compiler.progress} {mainFile} />
			</div>
		{:else if !ctrl.pages.length && ctrl.empty && !compiler.error}
			<div class="absolute inset-0 flex p-5">
				<p class="text-muted m-auto text-center text-sm">{m.draft_empty()}</p>
			</div>
		{/if}
	</div>
</div>
