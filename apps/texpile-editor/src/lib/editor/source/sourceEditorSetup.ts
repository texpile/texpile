// Assembles the CodeMirror extension stack for SourceEditor, and routes the language mode
// by file extension once the view exists.
import {
	EditorView,
	keymap,
	tooltips,
	lineNumbers,
	highlightActiveLine,
	rectangularSelection,
	crosshairCursor,
	type BlockInfo
} from '@codemirror/view';
import { cmDrawnSelection } from '$lib/editor/cmDrawnSelection';
import type { ViewUpdate } from '@codemirror/view';
import { EditorState, Prec, type Compartment, type Extension } from '@codemirror/state';
import { defaultKeymap } from '@codemirror/commands';
import { tabAcceptsCompletion, tabIndentBinding } from './extensions/keybindings/cmTabKey';
import { cmCommandKeys } from '$lib/keybindings/editors/cmCommandKeys';
import { cmEditorScope, languageOfFile } from '$lib/keybindings/editors/editorScopes';
import { MARKDOWN_LIST_MARKER, TYPST_LIST_MARKER, wrapIndent } from './extensions/wrap-indent/wrapIndent';
import { sourceMathSearch } from './extensions/math-search/sourceMathSearch';
import { bracketMatching, codeFolding, indentOnInput, foldGutter, LanguageDescription } from '@codemirror/language';
import { cmSyntaxHighlight } from '$lib/editor/source/cmHighlight';
import { cmNoteMarks } from '$lib/editor/source/extensions/note-marks/cmNoteMarks';
import { languages as cmlangdata } from '@codemirror/language-data';
import { searchKeymap } from '@codemirror/search';
import { closeSearchPanelAnimated, texpileSearch, toggleSearchPanel } from '$lib/editor/source/extensions/search-panel/searchPanel.svelte';
import { latexAutocomplete, latexIntellisense } from '$lib/languages/latex/intellisense/intellisense';
import { foldMarkerDom, foldMarkerTheme } from '$lib/languages/latex/intellisense/fold';
import { mdSourceShortcuts } from '$lib/languages/markdown/source/sourceExtensions';
import { typSourceShortcuts } from '$lib/languages/typst/source/sourceExtensions';
import { typstEnterContinuation } from '$lib/languages/typst/source/enterContinuation';
import { typstGoTo } from '$lib/languages/typst/intellisense/actions/goToDefinition';
import { createProjectFile, typstQuickFix } from '$lib/languages/typst/intellisense/actions/quickFix';
import { typstColorSwatches } from '$lib/languages/typst/intellisense/actions/colorSwatches';
import { guestSession } from '$lib/collab/guestSession';
import { mdPathCompletion } from '$lib/languages/markdown/pathCompletion';
import { cmSpellcheck, type IgnoredFinding } from '$lib/editor/spellcheck/cmSpellcheck';
import { isIgnored } from '$lib/problems/ignoredProblems';
import { proofreadIgnoreKey } from '$lib/problems/sources/proofreadProblems';
import type { SpellLanguage } from '$lib/editor/spellcheck/languages/spellLanguages';
import { lintGutter, linter } from '@codemirror/lint';
import { diagnosticHover } from './diagnostics/diagnosticHover';
import { comments, commentGutterHandlers } from '$lib/editor/visual/extensions/comments';
import { mathPreview } from '$lib/editor/source/extensions/math-preview/mathPreview';
import { starterGhost } from '$lib/editor/source/extensions/starter-ghost/starterGhost';
import { flashLineEffect, synctexFlash } from '$lib/languages/latex/source/synctexFlash';
import { sourceFigureMarks } from '$lib/draw/host/sourceMarks/sourceFigureMarks';
import { latexListContinuation } from '$lib/languages/latex/source/listContinuation';
import { bibtex } from '$lib/languages/bib/bibtexLanguage';
import { latex } from '$lib/languages/latex/source/latexLanguage';
import { caretDoctor } from '$lib/debug/caretDoctor';
import { m } from '$lib/paraglide/messages';
import { yCollab } from 'y-codemirror.next';
import { fileHistoryChanges, fileHistoryKeymap } from './cmUndoKeys';
import type * as Y from 'yjs';
import { gutterTheme, yRemoteLayoutFix } from './sourceEditorThemes';
import { tooltipCardTheme } from './tooltips/tooltipCardTheme';
import type { CollabBinding } from './sourceEditorTypes';
import { tocCaretListener } from '$lib/editor/visual/extensions/tableofcontents/tocCaretListener';
import { cmConflicts } from './cmConflicts';
import { changeGutterHandlers, cmChangeMarkers } from './cmChangeMarkers';
import { sourcePaste } from './paste/cmSourcePaste';
import type { PasteDialect } from '$lib/editor/paste/pastedImages';
import { dirname } from '$lib/workspace/fileSystem';
import { foldMemory } from './extensions/fold-memory/foldMemory';
import { trimAutoIndent } from './extensions/line-indent/trimAutoIndent';
import { sourceTooltipSpace } from './toolbar/tooltipSpace';
import { sourceSnippets } from '$lib/editor/snippets/cmSnippets';

// a commented line's number opens its thread, else a changed line's opens its change
function numberClicks(onSelectComment: ((id: string) => void) | undefined, changes: boolean) {
	const comment = onSelectComment ? commentGutterHandlers(onSelectComment) : null;
	return {
		mousedown: (view: EditorView, line: BlockInfo): boolean =>
			!!comment?.mousedown(view, line) || (changes && changeGutterHandlers.mousedown(view, line))
	};
}

export type SourceSetupDeps = {
	fileFor: string;
	/** the file whose folds are remembered, as its place is; none in a shared session, where neither is ours */
	foldsOf?: string | null;
	collab: CollabBinding | null;
	undoManager: Y.UndoManager | null;
	langConf: Compartment;
	roConf: Compartment;
	wrapConf: Compartment;
	lspConf: Compartment;
	keymapConf: Compartment;
	lineWrap: boolean;
	readOnly?: boolean;
	/** the language the file's text is checked in; read at each check, as the text can change it */
	spellLanguage: (source: string) => SpellLanguage | null;
	onAddComment?: (from: number, to: number) => void;
	onSelectComment?: (id: string) => void;
	/** the thread behind a comment id, for the hover card over its text and line number */
	onJumpToFile?: (names: string[]) => void;
	onOpenFileAt?: (file: string, line: number) => void;
	onScroll: () => void;
	updateListener: (u: ViewUpdate) => void;
};

// one per list marker: the same instance keeps the plugin, and its indents, through a reconfigure
const lineWraps = new Map<RegExp | null, Extension>();

export function sourceLineWrap(fileFor: string): Extension {
	const marker = /\.typ$/i.test(fileFor) ? TYPST_LIST_MARKER : /\.(md|markdown)$/i.test(fileFor) ? MARKDOWN_LIST_MARKER : null;
	let wrap = lineWraps.get(marker);
	if (!wrap) lineWraps.set(marker, (wrap = [EditorView.lineWrapping, wrapIndent(marker)]));
	return wrap;
}

function ignoredIn(fileFor: string): IgnoredFinding | undefined {
	return fileFor ? (f) => isIgnored(proofreadIgnoreKey(fileFor, f.rule, f.kind, f.words, f.line)) : undefined;
}

function pasteDialectOf(fileFor: string): PasteDialect | null {
	if (/\.tex$/i.test(fileFor)) return 'latex';
	if (/\.typ$/i.test(fileFor)) return 'typst';
	return /\.(md|markdown)$/i.test(fileFor) ? 'markdown' : null;
}

export function buildSourceExtensions(deps: SourceSetupDeps): Extension[] {
	const { fileFor, collab, onAddComment, onSelectComment } = deps;
	const pasteDialect = pasteDialectOf(fileFor);
	const snippetOptions = { stopUndoCapture: () => deps.undoManager?.stopCapturing() };
	return [
		cmEditorScope(languageOfFile(fileFor)),
		...(deps.readOnly ? [] : [cmChangeMarkers()]),
		// gutters render in extension order: lint goes before lineNumbers so it lands on their left
		// the hover first: hover cards share one box, which opens on the side the first one asks for
		...(!fileFor || /\.(tex|typ)$/i.test(fileFor) ? [lintGutter({ hoverTime: 0 }), Prec.high(diagnosticHover())] : []),
		// mounted only where the caller wants comments, so a standalone editor grows no gutter
		// column for a feature nothing feeds. Suggestions ride in here too, and a file whose editor
		// skips it still stages them, with nothing drawn to say so
		...(onAddComment
			? [
					comments({
						onAdd: (from, to) => onAddComment?.(from, to),
						onSelect: (id) => onSelectComment?.(id),
						addLabel: m.comments_add()
					})
				]
			: []),
		// the comment and change marks ride these cells (gutterLineClass), so the click on them has to be
		// handled by the gutter that owns them - EditorView.domEventHandlers only sees the text
		lineNumbers({ domEventHandlers: numberClicks(onSelectComment, !deps.readOnly) }),
		gutterTheme,
		// middle dots, which the monospace fonts carry, each centered in its cell; a ⋯ falls back to a font set off center
		codeFolding({ placeholderText: '···' }),
		...(deps.foldsOf ? [foldMemory(deps.foldsOf)] : []),
		highlightActiveLine(),
		...(collab ? [yCollab(collab.ytext, collab.awareness, { undoManager: deps.undoManager! }), yRemoteLayoutFix, fileHistoryChanges] : []),
		deps.roConf.of(deps.readOnly || collab?.readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
		// what a merge left marked, with a choice at each place; a read-only view has no choice to offer
		...(deps.readOnly || collab?.readOnly ? [] : [cmConflicts()]),
		deps.keymapConf.of([]),
		cmDrawnSelection(),
		// tooltips fit in the editor, not the window: tinymist's hover sits above its line and otherwise
		// covered the toolbar, under the toolbar's own layer
		tooltips({ tooltipSpace: sourceTooltipSpace }),
		tooltipCardTheme,
		// the cards are diagnosticHover's, so the lint package's own hover shows none of them a second time
		linter(null, { tooltipFilter: (ds) => ds.filter((d) => !d.renderMessage) }),
		// multiple cursors: the keymaps already bind the commands, but every transaction is
		// normalized down to one range until the state allows extra ones
		EditorState.allowMultipleSelections.of(true),
		rectangularSelection(),
		crosshairCursor(),
		bracketMatching(),
		indentOnInput(),
		trimAutoIndent(),
		deps.langConf.of([]),
		cmSyntaxHighlight(),
		// guests included: the sources read stores fed through the workspace provider, so a
		// session serves them from the shared doc
		// .bbl rides the LaTeX lane (its entries are LaTeX text) minus the starter ghost, which
		// offers a fresh-document skeleton a bibliography must never get
		...(!fileFor || /\.(tex|bbl|tikz)$/i.test(fileFor)
			? [
					latexIntellisense({ onJumpToFile: deps.onJumpToFile, onOpenFileAt: deps.onOpenFileAt }),
					// ahead of defaultKeymap below, so Enter reaches it first; it declines
					// everywhere except inside a list item and Enter then behaves normally
					latexListContinuation(),
					mathPreview(),
					...(!fileFor || /\.tex$/i.test(fileFor) ? [starterGhost(), sourceSnippets('latex', snippetOptions)] : []),
					...(fileFor && /\.(tex|tikz)$/i.test(fileFor) ? [sourceFigureMarks(fileFor)] : []),
					sourceMathSearch(),
					cmSpellcheck(deps.spellLanguage, undefined, ignoredIn(fileFor)),
					cmNoteMarks()
				]
			: /\.(md|markdown)$/i.test(fileFor)
				? // md chords; $-math, spellcheck and project file paths are dialect-free
					// the fold rail as .tex and .typ have it; lang-markdown already folds a heading's section
					[
						tabAcceptsCompletion,
						mdSourceShortcuts(),
						mdPathCompletion(),
						sourceSnippets('markdown', snippetOptions),
						mathPreview({ markdown: true }),
						sourceMathSearch(),
						cmSpellcheck(deps.spellLanguage, 'markdown', ignoredIn(fileFor)),
						cmNoteMarks(),
						foldGutter({ markerDOM: foldMarkerDom }),
						foldMarkerTheme
					]
				: /\.bib$/i.test(fileFor)
					? [latexAutocomplete({ bib: true })]
					: /\.typ$/i.test(fileFor)
						? // completion/hover/diagnostics arrive over LSP, filled into lspConf below. the fold
							// RAIL is mounted here rather than with the language, whose parser is a dynamic
							// import: a gutter arriving a second late shoves the text sideways on every open
							[
								// tinymist's list too, which lands later in lspConf
								tabAcceptsCompletion,
								typSourceShortcuts(),
								// ahead of defaultKeymap below, as latexListContinuation is
								typstEnterContinuation(),
								sourceSnippets('typst', snippetOptions),
								// server-backed, so inert until the LSP extension lands in lspConf
								typstGoTo({ onOpenFileAt: deps.onOpenFileAt, flash: (pos) => flashLineEffect.of(pos) }),
								// a guest's missing file would be created on its own disk, not the project's
								typstQuickFix({ onCreateFile: guestSession.active ? undefined : createProjectFile }),
								typstColorSwatches(),
								sourceFigureMarks(fileFor),
								cmSpellcheck(deps.spellLanguage, 'typst', ignoredIn(fileFor)),
								cmNoteMarks(),
								foldGutter({ markerDOM: foldMarkerDom }),
								foldMarkerTheme
							]
						: []),
		deps.lspConf.of([]),
		...(pasteDialect
			? [
					sourcePaste({
						dialect: pasteDialect,
						imageDir: () => dirname(fileFor) || null,
						stopUndoCapture: () => deps.undoManager?.stopCapturing()
					})
				]
			: []),
		synctexFlash(), // flash the line jumped to by SyncTeX inverse search / Find-in-Files
		// compact find/replace widget, floated top-right (styles in SourceEditor)
		texpileSearch(),
		cmCommandKeys({ 'editor.find': toggleSearchPanel }),
		keymap.of([
			{ key: 'Escape', run: closeSearchPanelAnimated },
			...defaultKeymap,
			// the file's history, which the visual editor and the disk share; a view with no text binding is read-only
			...(collab ? fileHistoryKeymap : []),
			...searchKeymap,
			tabIndentBinding
		]),
		deps.wrapConf.of(deps.lineWrap ? sourceLineWrap(fileFor) : []),
		// opt-in diagnostic for "the caret moved and I didn't move it"; see caretDoctor
		caretDoctor(),
		EditorView.contentAttributes.of({ spellcheck: 'false', 'data-gramm': 'false', 'data-enable-grammarly': 'false' }),
		// scrolling produces no ViewUpdate at all, so the update listener below never sees it
		EditorView.domEventHandlers({ scroll: () => deps.onScroll() }),
		EditorView.updateListener.of(deps.updateListener),
		tocCaretListener
	];
}

// language-data ships no .bib mode, and its LaTeX descriptor matches only .tex/.ltx, so
// .cls/.sty/.bbl are routed by hand rather than through matchFilename. an accessor, not the view:
// the async loads must not dispatch into an editor destroyed while they resolved
export function applySourceLanguage(getView: () => EditorView | null, fileFor: string, langConf: Compartment): void {
	if (fileFor && /\.bib$/i.test(fileFor)) {
		getView()?.dispatch({ effects: langConf.reconfigure(bibtex()) });
	} else if (fileFor && /\.typ$/i.test(fileFor)) {
		// the typst-syntax crate as wasm, dynamically imported: ~310KB nothing else needs
		void import('$lib/languages/typst/source/typstLanguage').then(({ typstLanguage }) =>
			getView()?.dispatch({ effects: langConf.reconfigure(typstLanguage()) })
		);
	} else if (/\.(md|markdown)$/i.test(fileFor)) {
		void import('$lib/languages/markdown/syntax/markdownSyntax').then(({ markdownSource }) =>
			getView()?.dispatch({ effects: langConf.reconfigure(markdownSource(cmlangdata)) })
		);
	} else if (!fileFor || /\.(tex|cls|sty|bbl|tikz)$/i.test(fileFor)) {
		// ours, not language-data's stex, which files nearly everything under a tag the shared
		// style leaves uncoloured
		getView()?.dispatch({ effects: langConf.reconfigure(latex(/\.(cls|sty)$/i.test(fileFor))) });
	} else {
		const desc = LanguageDescription.matchFilename(cmlangdata, fileFor);
		desc?.load().then((lang) => getView()?.dispatch({ effects: langConf.reconfigure(lang) }));
	}
}
