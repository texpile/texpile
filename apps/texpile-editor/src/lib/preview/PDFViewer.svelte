<script lang="ts">
	// controlled: pass src (a texfile:// URL or bytes); uncontrolled: omit src and it follows pdfStore
	import { PdfViewer, PdfToolbar, PdfRenderer, type PdfSource, type PdfViewerActions } from '$lib/pdf-view';
	import PdfActionsBridge from './PdfActionsBridge.svelte';
	import PreviewHeader from './PreviewHeader.svelte';
	import PdfSearchBar from '$lib/pdf-view/PdfSearchBar.svelte';
	import ColorVisionFilter from './colorVision/ColorVisionFilter.svelte';
	import { pdfStore } from '$lib/stores/pdfStore';
	import { FLOATING_BAR_BOTTOM } from '$lib/editor/floatingBar';
	import { pdfFindToggle } from '$lib/stores/editorStore';
	import { pdfViewFind } from './pdfViewFind';
	import { resizeCover } from '$lib/resizing/resizeCover';
	import { X } from '@lucide/svelte';
	import PreviewPaneButtons from './PreviewPaneButtons.svelte';
	import PdfSplitViews from './PdfSplitViews.svelte';
	import PdfViewScope from '$lib/pdf-view/PdfViewScope.svelte';
	import { tip } from '$lib/components/tooltip.svelte';
	import { m } from '$lib/paraglide/messages';
	import { savePdfBytes } from '$lib/workspace/fileSystem';
	import { layout, updateLayout } from '$lib/storage/layout';
	import { rememberPdfZoom } from './zoom/rememberPdfZoom';
	import { pagesInverted } from './invertColors/pagesInverted';
	import { untrack, type Snippet } from 'svelte';
	import { pdfComments } from '$lib/pdf-comments/pdfCommentsHost.svelte';
	import PdfCommentLayer from '$lib/pdf-comments/view/PdfCommentLayer.svelte';
	import type { PDFViewerCore } from '$lib/pdf-view/pdf-viewer/PDFViewerCore';
	import { editorGroups } from '$lib/workspace/groups/editorGroups.svelte';

	type Props = {
		filename?: string;
		/** the name Save PDF offers, where `filename` is only a caption */
		saveName?: string;
		src?: string | ArrayBuffer;
		/** SyncTeX inverse search: double-click reports page + position (PDF points) plus the clicked word for anchoring. */
		/** `view`: which view of a split preview was double-clicked, so the jump lands in the editor beside it */
		onPageClick?: (page: number, x: number, y: number, selectText?: string, view?: number) => void;
		/** what the pane is called while there is no document to show; a PDF on screen needs no caption */
		label?: string;
		/** move the preview into its own window; null in the popped-out body, which needs no button */
		onPopout?: (() => void) | null;
		/** hide the docked pane */
		onClose?: (() => void) | null;
		/** where this viewer sits: the docked preview pane (its bar is the pane's only row and stands
		 *  in for a tab strip), a .pdf opened as a file in the editor column (under the tabs, beside the
		 *  preview divider), or the popped-out window */
		placement?: 'pane' | 'file' | 'window';
		/** the project's controls (Compile and the rest), at the start of the top view's bar */
		controls?: Snippet;
		/** the controls show a running compile's status, in the page number's place */
		pagesHidden?: boolean;
	};
	let {
		filename,
		saveName,
		src,
		onPageClick,
		label,
		onPopout,
		onClose,
		placement = 'window',
		controls,
		pagesHidden = false
	}: Props = $props();
	const asTabStrip = $derived(placement === 'pane');
	const inEditor = $derived(placement === 'file');
	// the preview splits; a .pdf opened as a tab is a file like any other
	const splittable = $derived(placement !== 'file');
	const inverted = $derived(pagesInverted());

	let actions: PdfViewerActions | null = null;
	/** SyncTeX forward search: scroll to and flash a box. (x, y) is the box origin in PDF points, top-left, y down. */
	export function scrollToPosition(page: number, x: number, y: number, width?: number, height?: number, view?: number): void {
		actions?.scrollToPosition?.(page, x, y, width, height, view);
	}

	let pdfSource = $state<PdfSource | null>(null);
	// stacked editors and the split preview share one divider
	const rowLink = {
		get at() {
			return (editorGroups.rowTops[1] ?? 1) - 1;
		},
		get columnHeight() {
			return editorGroups.columnHeight;
		},
		moveTo: (y: number) => editorGroups.moveRowDividerTo(y),
		even: () => editorGroups.resizeSplit('row', 0.5),
		get lit() {
			return editorGroups.rowDivider;
		},
		set lit(state) {
			editorGroups.rowDivider = state;
		}
	};
	/** each view's pages, by its place, for the comments drawn over them */
	let viewers = $state.raw<(PDFViewerCore | null)[]>([null, null]);
	let commentLayers = $state<(PdfCommentLayer | undefined)[]>([]);
	/** each view's find bar, by its place */
	let finds = $state([false, false]);
	// as a tab, this viewer is what Ctrl+F means; the pane and the window are never the active tab
	$effect(() => {
		if (!inEditor) return;
		pdfFindToggle.current = () => (finds[0] = !finds[0]);
		return () => (pdfFindToggle.current = null);
	});
	let loading = $state(false);
	let error = $state<string | null>(null);
	let lastUrl = '';
	// logical document id (path without the &t= cache-bust): unchanged across recompiles so the
	// viewer keeps its scroll, changed when a different PDF opens so it resets to the top
	let docKey = $state<string | undefined>(undefined);
	function docKeyOf(url: string) {
		return url.replace(/[?&]t=\d+/, '');
	}
	let fetchGen = 0;

	async function fetchPdf(url: string) {
		// keep the current PDF (and its scroll) on screen while a recompile's bytes fetch; only show
		// the blocking "Loading" state on the very first load, when there's nothing to keep
		const gen = ++fetchGen;
		const firstLoad = pdfSource === null;
		if (firstLoad) loading = true;
		error = null;
		try {
			const res = await fetch(url, { cache: 'no-store' });
			if (!res.ok) throw new Error(`Could not load the PDF (${res.status}).`);
			const buf = await res.arrayBuffer();
			if (gen !== fetchGen) return; // a newer load started while we fetched; don't clobber its result
			if (buf.byteLength === 0) throw new Error('The PDF is empty.');
			docKey = docKeyOf(url);
			pdfSource = buf;
			lastUrl = url;
		} catch (e) {
			// a recompile's PDF can be caught mid-write (truncated/empty for a beat): keep the current
			// PDF up rather than blanking it, which would remount the viewer (loading flash + lost
			// cross-fade). But surface the error on the first load, or on a genuine switch to a
			// DIFFERENT document, instead of silently leaving the old one on screen.
			const switching = firstLoad || docKeyOf(url) !== docKey;
			if (switching && gen === fetchGen) {
				error = e instanceof Error ? e.message : 'Could not load the PDF.';
				pdfSource = null;
				docKey = undefined;
			}
		} finally {
			if (gen === fetchGen) loading = false;
		}
	}

	function apply(input: string | ArrayBuffer | null | undefined) {
		if (input instanceof ArrayBuffer) {
			// guest session: each recompile is a fresh buffer but the same logical file
			docKey = filename ?? 'pdf';
			pdfSource = input;
			loading = false;
			error = null;
		} else if (typeof input === 'string') {
			if (input !== lastUrl) fetchPdf(input);
		} else {
			pdfSource = null;
			loading = false;
			error = null;
			lastUrl = '';
			docKey = undefined;
		}
	}

	$effect(() => {
		if (src !== undefined) apply(src);
	});

	// no src given: follow pdfStore
	$effect(() => {
		if (src !== undefined) return;
		const pdf = pdfStore.current;
		untrack(() => apply(pdf));
	});
</script>

<!-- the bar stands in for a tab strip, so it carries the file name the way the tabs carry theirs; under
     a real tab strip (the editor column) the tab already says it -->
{#snippet leading()}
	<span class="truncate text-sm">{filename}</span>
{/snippet}

<!-- pinned outside the collapsing groups: the one control that is not a viewer setting must not
     disappear into the "..." when the pane narrows -->
{#snippet trailing()}
	{#if onPopout}<PreviewPaneButtons {onPopout} {onClose} />{/if}
{/snippet}

<!-- where the top bar has the popout, so the two bars line up -->
{#snippet closeSplit()}
	<button onclick={() => updateLayout({ pdfSplit: false })} use:tip={m.pdf_split_close()} aria-label={m.pdf_split_close()}>
		<X size={16} />
	</button>
{/snippet}

<!-- each view's own bar; the top one also carries the project's controls and the popout -->
{#snippet toolbar(place: number)}
	<PdfViewScope {place}>
		<PdfToolbar
			leading={place > 0 ? undefined : (controls ?? (filename && !inEditor ? leading : undefined))}
			leadIsControls={place === 0 && !!controls}
			trailing={place > 0 ? closeSplit : onPopout ? trailing : undefined}
			{asTabStrip}
			{inEditor}
			inPopout={placement === 'window'}
			documentMenu={place === 0}
			pagesHidden={place === 0 && pagesHidden}
			findOpen={finds[place]}
			onToggleFind={() => (finds[place] = !finds[place])}
			invertable
		/>
	</PdfViewScope>
{/snippet}

{#if pdfSource && !error}
	<div class="flex h-full w-full flex-col">
		<!-- the viewer holds the bytes but not the native bridge, so the save dialog is injected here -->
		<PdfViewer
			src={pdfSource}
			documentKey={docKey}
			downloadFilename={saveName || filename}
			onSavePdf={savePdfBytes}
			zoom={layout.current.pdfZoom}
			onzoom={rememberPdfZoom}
			contextItems={(e) => commentLayers.flatMap((layer) => layer?.menuItems(e) ?? [])}
		>
			{@render toolbar(0)}
			<PdfActionsBridge onActions={(a) => (actions = a)} />
			<PdfSplitViews
				split={splittable && layout.current.pdfSplit}
				fraction={layout.current.pdfSplitFraction}
				onResize={(f) => updateLayout({ pdfSplitFraction: f })}
				link={placement === 'pane' && editorGroups.rowTops.length > 1 ? rowLink : null}
				edge={asTabStrip ? 36 : 40}
			>
				{#snippet view(place)}
					{#if place > 0}{@render toolbar(place)}{/if}
					<!-- the find bar drops over the pages, under the toolbar -->
					<div
						class="relative flex min-h-0 flex-1 flex-col"
						data-pdf-view
						data-resize-cover={filename ?? label ?? ''}
						{@attach resizeCover}
						tabindex="-1"
						{@attach pdfViewFind(
							() => (finds[place] = !finds[place]),
							() => (finds[place] = false)
						)}
					>
						<PdfViewScope {place}><PdfSearchBar open={finds[place]} onClose={() => (finds[place] = false)} /></PdfViewScope>
						<!-- darkMode inverts the page canvases.
						     the scrollbar repeats app.css's, whose rule cannot reach into the shadow DOM -->
						<ColorVisionFilter class="flex min-h-0 flex-1 flex-col">
							<PdfRenderer
								onPageClick={(page, x, y, text) =>
									onPageClick?.(page, x, y, text, splittable && layout.current.pdfSplit ? place : undefined)}
								darkMode={inverted}
								backgroundColor="var(--pdf-page-area-bg)"
								pageShadow="var(--page-shadow)"
								scrollbarThumbColor="color-mix(in oklab, var(--color-surface-950-50) 30%, transparent)"
								scrollbarTrackColor="transparent"
								scrollbarThumbHoverColor="color-mix(in oklab, var(--color-surface-950-50) 45%, transparent)"
								scrollbarWidth="10px"
								scrollInsetRight={inEditor ? '3px' : undefined}
								topInset={inEditor ? FLOATING_BAR_BOTTOM + 8 : 0}
								onViewer={(viewer) => (viewers = viewers.map((v, i) => (i === place ? viewer : v)))}
							/>
						</ColorVisionFilter>
						{#if viewers[place] && pdfComments.current && !inEditor}
							{#key viewers[place]}
								<PdfCommentLayer bind:this={commentLayers[place]} host={pdfComments.current} viewer={viewers[place]} />
							{/key}
						{/if}
					</div>
				{/snippet}
			</PdfSplitViews>
		</PdfViewer>
	</div>
{:else}
	<!-- the bar is the viewer's; until there is a document the pane still needs its label and popout -->
	<div class="flex h-full w-full flex-col">
		{#if label || controls}<PreviewHeader {label} {controls} {onPopout} {asTabStrip} />{/if}
		{#if loading && !pdfSource}
			<div class="text-muted flex min-h-0 flex-1 items-center justify-center text-sm">Loading PDF…</div>
		{:else if error}
			<div class="text-error-ink flex min-h-0 flex-1 items-center justify-center p-4 text-center text-sm">{error}</div>
		{:else}
			<div class="text-muted flex min-h-0 flex-1 items-center justify-center p-4 text-center text-sm">Compile to preview the PDF.</div>
		{/if}
	</div>
{/if}
