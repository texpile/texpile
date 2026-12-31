<script lang="ts">
	import { recordVisualEdit } from '$lib/editor/visual/suggest/record/suggestSetup';
	// The Typst visual editor: its OWN ProseMirror over typSchema, third sibling of EditorView and
	// MarkdownEditorView. Extensions are shared only where they are schema-agnostic (they read
	// state.schema); everything whose editing model is LaTeX-shaped (tables, MathLive, images,
	// intellisense, citations, the latex clipboard) is deliberately absent — those constructs
	// live in raw islands until they get typst-aware machinery (see typSchema's comment).
	import { onDestroy, onMount, untrack } from 'svelte';
	import { EditorState, type Transaction } from 'prosemirror-state';
	import type { EditorView } from 'prosemirror-view';
	import type { Node as PMNode } from 'prosemirror-model';
	import { padTablesInState } from '$lib/editor/visual/padTables';
	import { typSchema } from './schema';
	import { typstEditorPlugins } from './typstEditorSetup';
	import { typstNodeViews } from './typstNodeViews';
	import { typstNamesNow } from './core/scope/fileScopeNow.svelte';
	import { readyTypstMath } from '../syntax/typstMathReader';
	import { swapParsedDoc, swapDocForNewFile, docSwapKind } from '$lib/editor/visual/docSwap';
	import { referenceStore } from '$lib/stores/editorStore';
	import { groupView } from '$lib/editor/visual/groupView.svelte';
	import { createCanvasView, showDocumentPage, windowInvalidation } from '$lib/editor/canvas';
	import { typstPageFill } from './extensions/css/typstPageFill';
	import { canvasMount } from '$lib/editor/visual/mount/canvasMount.svelte';
	import type { BiblatexReference } from '$lib/languages/bib/biblatex';
	import ContextMenu from '$lib/editor/visual/contextMenu/ContextMenu.svelte';
	import type { ShowInOutput } from '$lib/editor/visual/contextMenu/showInOutput';
	import type { SpellLanguage } from '$lib/editor/spellcheck/languages/spellLanguages';
	import { syncPmComments } from '$lib/editor/visual/extensions/pmCommentsSync.svelte';
	import type { CommentAnchor } from '$lib/comments/anchor';
	import type { SourceAnchorFn } from '$lib/editor/visual/extensions/pmComments';
	import type { CommentRange } from '$lib/editor/visual/extensions/comments';
	import type { RegionParser, SourceMap } from '$lib/editor/visual/sourceSpans';
	import '$lib/editor/canvas/frame/canvasRoot.css';

	type Props = {
		/** false in a parked editor group: no typing, and it follows the focused editor on the same file */
		live?: boolean;
		localValue?: PMNode | null;
		onLocalChange?: (value: PMNode) => void;
		onSelectionChange?: () => void;
		placeholder?: string;
		onReady?: () => void;
		/** the link tooltip's Open action: return true when handled in-app, false for the browser. */
		onOpenLink?: (href: string) => boolean;
		/** the open file's directory; #include chips resolve their paths against it */
		docDir?: string;
		docPath?: string | null;
		/** the project's bibliography; @target chips resolve against it for display */
		localReferences?: BiblatexReference[];
		/** review comments, same contract as the latex EditorView; see extensions/pmComments */
		commentRanges?: CommentRange[];
		sourceMap?: SourceMap;
		/** the file's text, the stretch of it the document is, and its parser: what suggestions are drawn from */
		texSource?: string;
		bodyRange?: { from: number; to: number };
		regionParser?: RegionParser | null;
		/** the selection as a range of the file; see pmComments */
		sourceAnchor?: SourceAnchorFn;
		selectedComment?: string | null;
		onSelectComment?: (id: string | null) => void;
		onAddComment?: (anchor: CommentAnchor | null) => void;
		/** pick citations from Zotero, offered in the context menu when present */
		onInsertCitation?: () => void;
		/** cite by DOI or arXiv ID, offered in the context menu when present */
		onCiteByDoi?: () => void;
		/** Show in PDF from the right-click menu */
		showInOutput?: ShowInOutput;
		/** the language this file's spelling is checked in; null checks nothing */
		spellLanguage?: SpellLanguage | null;
		onCommentsPlaced?: (lost: string[]) => void;
		addCommentLabel?: string;
		/** a composer is open for a selection here; false clears the pending selection tint */
		commentPendingActive?: boolean;
	};

	let {
		live = true,
		localValue = null,
		onLocalChange,
		onSelectionChange,
		placeholder = '',
		onReady,
		onOpenLink,
		docDir = '',
		docPath = null,
		localReferences = [],
		commentRanges = [],
		sourceMap = { leaves: [], blocks: [] },
		texSource = '',
		bodyRange = { from: 0, to: 0 },
		regionParser = null,
		sourceAnchor,
		selectedComment = null,
		onSelectComment,
		onAddComment,
		onInsertCitation,
		onCiteByDoi,
		showInOutput,
		spellLanguage = 'en',
		onCommentsPlaced,
		addCommentLabel = 'Comment',
		commentPendingActive = false
	}: Props = $props();

	$effect(() => {
		referenceStore.current = localReferences;
	});

	let editor: HTMLElement | null = $state(null);
	let editorView: EditorView | null = $state(null);
	const group = groupView({ view: () => editorView, live: () => live, path: () => docPath ?? null });
	const documentPage = $derived(typstPageFill(texSource));
	$effect(() => {
		if (editorView) showDocumentPage(editorView.dom, documentPage);
	});
	const mount = canvasMount({
		view: () => editorView,
		path: () => docPath ?? null,
		imageDirectory: () => docDir,
		cropFormat: 'typst',
		isMainFile: () => true,
		onReady: () => onReady?.()
	});
	const isLive = $derived(live);

	onMount(async () => {
		// the math fields read and write each equation's Typst, parsed by Typst's own parser
		const [{ mathlivePlugin, mlarrowHandlers }] = await Promise.all([
			import('$lib/editor/visual/extensions/mathlivebridge/mlplugin'),
			readyTypstMath()
		]);
		if (!editor) return;

		const plugins = typstEditorPlugins({
			mathlivePlugin,
			mlarrowHandlers,
			docDir: () => docDir,
			placeholder,
			onOpenLink,
			onSelectComment,
			onAddComment,
			sourceAnchor,
			addCommentLabel,
			spellLanguage: () => spellLanguage,
			filePath: () => docPath ?? null
		});

		let editorState = EditorState.create({ schema: typSchema, plugins, doc: localValue ?? undefined });
		editorState = padTablesInState(editorState);

		editorView = createCanvasView(
			editor,
			{
				attributes: { class: 'TexpileEditor TypstEditor', spellcheck: 'false' },
				state: editorState,
				language: 'typst',
				...typstNodeViews(() => docDir),
				editable: group.editable,
				parked: group.parked,
				dispatchTransaction(this: EditorView, incoming: Transaction) {
					// async plugins (spellcheck) can dispatch into a destroyed view on tab switches
					if (this.isDestroyed) return;
					const transaction = recordVisualEdit(this.state, incoming);
					const newState = this.state.apply(transaction);
					this.updateState(newState);
					// collabRemotePatch: a collaborator's edit patched in from the shared doc. It is
					// already IN the shared doc, so reporting it as a local change would echo it back
					if (onLocalChange && transaction.docChanged && !transaction.getMeta('collabRemotePatch')) onLocalChange(newState.doc);
					if (transaction.getMeta('collabRemotePatch')) remotePatches++;
					if (onSelectionChange && (transaction.selectionSet || transaction.docChanged)) onSelectionChange();
				}
			},
			mount.setup(editor)
		);

		group.claim(editorView);
		if (live) editorView.focus();
	});

	let mountedDoc: PMNode | null = null;
	let mountedPath: string | null = null;
	let wasHeld = false;
	// its own effect: the swap below must not run again for a change of focus alone
	$effect(() => {
		if (!live) wasHeld = true;
		else queueMicrotask(() => (wasHeld = false));
	});
	/** bumped only on doc SWAPS (see pmCommentsSync); typing maps ranges instead */
	let docEpoch = $state(0);
	let remotePatches = $state(0);
	// an editor group's props arrive spread, so a read of one tracks all of them; only a new document may swap
	const incomingDoc = $derived(localValue);
	const incomingPath = $derived(docPath);
	$effect(() => {
		const next = incomingDoc;
		const path = incomingPath;
		if (!editorView || !next) return;
		if (mountedDoc === null) {
			mountedDoc = next;
			mountedPath = path;
			return;
		}
		// the document already in the view, edits and suggestions laid in since, stays
		if (next === mountedDoc && path === mountedPath) return;
		// a document held still while this one was parsed: it takes the keyboard the way a fresh build does
		const takesFocus = wasHeld && untrack(() => live);
		const kind = docSwapKind(next, editorView.state.doc, path, mountedPath);
		mountedDoc = next;
		mountedPath = path;
		if (kind === 'none') return;
		if (kind === 'newFile') swapDocForNewFile(editorView, typSchema, next);
		else swapParsedDoc(editorView, typSchema, next);
		docEpoch++;
		if (kind === 'newFile') {
			mount.swappedFile(editorView);
			if (takesFocus) editorView.focus();
		}
	});

	// after the swap effect, so the sync reads the newly-installed document
	syncPmComments({
		view: () => editorView,
		live: () => isLive,
		ranges: () => commentRanges,
		map: () => sourceMap,
		text: () => texSource,
		body: () => bodyRange,
		parse: () => regionParser,
		epoch: () => docEpoch,
		patched: () => remotePatches,
		selected: () => selectedComment,
		onPlaced: (lost) => onCommentsPlaced?.(lost),
		pendingActive: () => commentPendingActive
	});

	// a call drawn by a name the file's scope gives it is built again when the names change
	let drawnNames = typstNamesNow.current;
	$effect(() => {
		const names = typstNamesNow.current;
		if (names === drawnNames) return;
		drawnNames = names;
		const view = untrack(() => editorView);
		if (view) windowInvalidation(view.dom.ownerDocument.defaultView ?? window).fire({ kind: 'store', name: 'typstNames' });
	});

	onDestroy(() => {
		editorView?.destroy();
		group.release(editorView);
	});
</script>

<main bind:this={editor}></main>

<ContextMenu dialect="typst" {onAddComment} {sourceAnchor} {onInsertCitation} {onCiteByDoi} {showInOutput} />

<style lang="postcss">
	@reference "../../../../app.css";

	/* (the code-block card's quiet inset is now the shared default in cmview.ts, so the override
	   that used to live here is gone) */

	/* raw-island insets are tightened in RawLatexView itself (all dialects), nothing typst-specific */

	/* the number Typst prints: the editor's own count, then the one the last compile printed */
	:global(.TypstEditor .block-math-container[data-printed-number]:not([data-printed-number=''])::after) {
		content: attr(data-printed-number);
		position: absolute;
		right: calc(var(--spacing) * 4);
		top: 50%;
		translate: 0 -50%;
		font-weight: 500;
		color: var(--muted-text);
		user-select: none;
		pointer-events: none;
	}
	/* keep the hover gear clear of the number, the way the LaTeX number pushes it left */
	:global(.TypstEditor .block-math-container[data-printed-number]:not([data-printed-number='']) .math-settings-container) {
		right: calc(var(--spacing) * 20);
	}

	/* figure-wrapped tables render through the shared tableWrapperView (typst mode), which owns
	   the "Table N" header and caption layout; numbering stays approximate (raw-island tables
	   aren't counted, the preview is the authority) */

	:global(.TypstEditor .term-item) {
		margin: calc(var(--spacing) * 1) 0;
		padding-left: calc(var(--spacing) * 8);
		display: flow-root;
	}
	/* a float keeps the browser from typing a description's first letter into the name beside it */
	:global(.TypstEditor .term-title) {
		float: left;
		margin-left: calc(var(--spacing) * -8);
		margin-right: 0.6em;
		font-weight: 600;
	}
	:global(.TypstEditor .term-title + p) {
		display: inline;
	}
</style>
