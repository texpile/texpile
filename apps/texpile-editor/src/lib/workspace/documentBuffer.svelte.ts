// The open file's buffers, and every way they can be edited.
//
// For a .tex file `texSource` is the single source of truth: the whole file, as raw text. The
// visual editor is a VIEW over it - entry parses into `visualDoc` + `docMeta`, every visual edit
// serializes straight back into `texSource`, and source mode binds to it directly. No rival copy
// can drift. Non-.tex text files bypass all that and edit `rawContent` directly.
import { isDirty } from '$lib/workspace/workspaceStore';
import type { ParsedLatexFile } from '$lib/workspace/latexRoundtrip';
import { latexRegionParser } from '$lib/workspace/regionParse/regionParseClient';
import { newVersionOf, noteRecordedSuggestions, rebuildAfterEdit, writeVisualFile } from '$lib/workspace/suggestions/visualWrite';
import { misreadBuild } from '$lib/workspace/suggestions/buildMisread';
import { parseMarkdownRegion } from '$lib/languages/markdown/visual/roundtrip';
import { parseTypstRegion } from '$lib/languages/typst/visual/roundtrip';
import { emptyMap, mapOfText, type RegionParser, type SourceMap } from '$lib/editor/visual/sourceSpans';
import { verifiedSerialize } from '$lib/workspace/verifiedSerialize';
import { replacePreambleSpan, type PreambleSpan } from '$lib/languages/latex/visual/core/title/preambleFields';
import { basename, relativeTo, samePath, type Eol } from '$lib/workspace/fileSystem';
import { packageFeatures } from '$lib/workspace/document/menuOffers/packageFeatures';
import { templateFeaturesStore } from '$lib/stores/editorStore';
import {
	documentPackages,
	documentPackagesNow,
	filePackages,
	filePackagesNow,
	isDegraded
} from '$lib/languages/latex/intellisense/packages/loadedPackages';
import { documentHyphenationLanguage } from '$lib/editor/canvas/layout/linebreak/documentHyphenationLanguage';
import { crossRefNamesFromPreamble } from '$lib/languages/latex/visual/core/references/crossRefNames';
import { environmentHeadsFor, environmentNamesIn } from '$lib/languages/latex/visual/extensions/environment/environmentHeads';
import type { InsertSource } from '$lib/workspace/document/menuOffers/fileInserts';
import { bibliographyName } from '$lib/languages/latex/visual/extensions/bibliography/bibliographyName';
import type { MacroDef } from '$lib/editor/source/extensions/math-preview/macroScan';
import { NO_SCANS } from './documentScans';
import { findConflicts, hasConflictMarkers, hasMarkerLines } from '$lib/workspace/scm/conflictMarkers';
import { gitChanges, isConflicted } from '$lib/workspace/scm/gitStore';
import type { Node as PMNode } from 'prosemirror-model';
import { liveText } from '$lib/buffers/liveText.svelte';
import { standaloneText, type DocumentText } from '$lib/buffers/documentText';

export type FileKind = 'tex' | 'md' | 'typ' | 'bib' | 'pdf' | 'image' | 'media' | 'binary' | 'text' | null;
export type DocMeta = Pick<ParsedLatexFile, 'preamble' | 'postamble' | 'hadDocumentEnv' | 'table'> | null;

const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|bmp|ico)$/i;
const MEDIA_EXT = /\.(mp4|m4v|webm|mov|mkv|ogv|mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
const BINARY_EXT = /\.(pdf|zip|gz|tar|otf|ttf|woff2?|eot|docx?|pptx?|xlsx?|bin|avi|wmv|flv)$/i;

export function fileKind(path: string | null): FileKind {
	if (!path) return null;
	if (/\.tex$/i.test(path)) return 'tex';
	if (/\.(md|markdown)$/i.test(path)) return 'md';
	if (/\.typ$/i.test(path)) return 'typ';
	if (/\.bib$/i.test(path)) return 'bib';
	if (/\.pdf$/i.test(path)) return 'pdf';
	if (IMAGE_EXT.test(path)) return 'image';
	if (MEDIA_EXT.test(path)) return 'media';
	if (BINARY_EXT.test(path)) return 'binary';
	return 'text';
}

/** kinds that parse into the visual (ProseMirror) editor and hold their source in texSource. */
export function hasVisualMode(kind: FileKind): kind is 'tex' | 'md' | 'typ' {
	return kind === 'tex' || kind === 'md' || kind === 'typ';
}

/** the dialect the parser / serializer should use for a structured kind. */
export function formatOf(kind: FileKind): 'tex' | 'md' | 'typ' {
	return kind === 'md' ? 'md' : kind === 'typ' ? 'typ' : 'tex';
}

/** kinds edited as raw text in the source editor, with no visual representation. */
/** kinds shown by a viewer, with nothing loaded into a text buffer */
export function isViewerKind(kind: FileKind): kind is 'pdf' | 'image' | 'media' | 'binary' {
	return kind === 'pdf' || kind === 'image' || kind === 'media' || kind === 'binary';
}

export function isRawTextKind(kind: FileKind): kind is 'text' | 'bib' {
	return kind === 'text' || kind === 'bib';
}

export type DocumentBufferDeps = {
	/** the file's text in the buffers; absent or null for a file they do not hold, which gets a text of its own */
	textModel?(path: string): DocumentText | null;
	/** what is on disk as far as the buffers know, LF */
	baselineOf?(path: string): string | null;
	/** write immediately, notifying the user; force bypasses the external-write guard (conflict
	 * modal's "keep mine", where the user has seen disk differs and chosen to overwrite) */
	writeNow(path: string, force?: boolean): void;
	/** re-parse into the visual doc after a wholesale source replacement */
	rebuildVisual(): void;
	isVisualMode(): boolean;
	/** the doc's parse just went stale; the collab layer re-parses on the lull */
	noteLocalEdit(): void;
	/** a visual edit is about to go into the file's text */
	beforeLocalEdit?(): void;
	/** the user is typing: a pending mode-switch scroll anchor is moot */
	clearPendingAnchor(): void;
	/** macro-defining text from the main file's include chain, as the parse saw it */
	projectMacros?(): string;
	/** a parse of `source` is about to be drawn */
	adoptingText?(source: string, macros: Record<string, MacroDef>): void;
	offerInserts?(file: InsertSource): Promise<unknown> | null;
	/** the document a file's text parses to, for the save check; null when it cannot be parsed
	 *  now (a timeout), which leaves the file as serialized. Absent: no save check */
	reparse?(text: string, format: 'tex' | 'md' | 'typ'): Promise<PMNode | null>;
	/** the saved `text` reads back other than the editor shows, by `difference`: the editor takes the file's reading */
	savedReadsOtherwise?(text: string, difference: string): void;
	/** the save check could not parse the file in time, so this save went out unchecked */
	noteSaveUnchecked?(path: string): void;
	/** a save that may not reopen as shown is about to go out: `text` is the file as it stood before */
	keepVersionBefore?(path: string, text: string): void;
};

/** The file holds a whole place a merge marked, or git still counts it as unmerged and a marker line
 *  is left: reopened after a place was settled by hand with one line missed, it is not done. */
function inMerge(path: string, text: string): boolean {
	if (hasConflictMarkers(text)) return true;
	return hasMarkerLines(text) && unmerged(path);
}

function unmerged(path: string | null): boolean {
	return !!path && gitChanges.current.some((c) => isConflicted(c.x, c.y) && samePath(c.path, path));
}

export class DocumentBuffer {
	private keptBefore = new Map<string, string>();
	path = $state<string | null>(null);
	loadError = $state<string | null>(null);
	/** the file is gone from disk, so what is loaded is empty. Only reachable through a comparison,
	 *  where a deleted file is the thing being looked at rather than a file that failed to open. */
	deletedOnDisk = $state(false);
	/** the file looks binary and was not read; the pane offers to open it as text anyway */
	binaryWarning = $state<{ path: string; size: number } | null>(null);
	encodingIssue = $state<string | null>(null);
	/** the file came in holding places a merge marked, which the visual editor would show as
	 *  stray paragraphs of <<<<<<< and =======. The source editor offers a choice at each, so the
	 *  file stays there until it is opened afresh, even once every place is chosen: flipping to
	 *  the visual editor under the author's last click would be its own surprise. */
	conflicted = $state(false);
	/** marked places still waiting for a choice, counted only in a file that came in with some */
	conflictsLeft = $derived(this.conflicted ? findConflicts(this.buffer).length : 0);
	/** every place chosen, but a marker line left behind (a place settled by hand, one line of it
	 *  missed) while git still counts the file unmerged: Complete Merge refuses the file, so it is not
	 *  done here either. Once the merge is saved, a line like a heading's ======= is the author's */
	strayMarkers = $derived(this.conflicted && this.conflictsLeft === 0 && hasMarkerLines(this.buffer) && unmerged(this.path));

	/** the open file's text in the model; both views below read it */
	private model = $state.raw<DocumentText | null>(null);
	private visualKind = $state(false);
	private standalone = false;
	/** the path the model was made for, which a rename moves ahead of a guest's shared text */
	private modelPath: string | null = null;
	/** the text the file opened with, the baseline of a file no buffer holds */
	private opened = '';
	docMeta = $state<DocMeta>(null);
	visualDoc = $state<PMNode | null>(null);
	/** the editor's current body doc; needed to re-serialize when an inline preamble-frontmatter
	 * field rewrites the preamble without touching the body */
	lastDoc = $state<PMNode | null>(null);
	/** the environments the printed heads were read for */
	private headNames = new Set<string>();
	/** the text `lastDoc` serializes to; null once the text moved on without it */
	lastDocSource = $state.raw<string | null>(null);
	/** where every run and block of `lastDoc` sits in texSource; empty until a parse has landed */
	sourceMap = $state.raw<SourceMap>(emptyMap());
	/** a re-parse of texSource is in flight: the doc on screen predates it, so its transactions
	 * (node views settling on mount, a keystroke) must not serialize over the newer text */
	visualStale = false;

	eol = $state<Eol>('\n');

	kind = $derived(fileKind(this.path));

	constructor(private deps: DocumentBufferDeps) {}

	/** the whole .tex, .md or .typ file; in the visual editor the text its document shows, which a collaborator's
	 *  change or a history step reaches once parsed, so the source map always describes it */
	get texSource(): string {
		if (!this.model || !this.visualKind) return '';
		if (this.lastDocSource !== null && this.deps.isVisualMode()) return this.lastDocSource;
		return liveText(this.model.text);
	}

	/** the file's text as written, a figure tab's edits included before the visual editor parses them */
	get fileText(): string {
		return this.model ? liveText(this.model.text) : '';
	}

	/** sets aside the visual editor's text when the file's differs, so the next rebuild reads the file */
	dropVisualText(): boolean {
		if (!this.model || this.lastDocSource === null || this.lastDocSource === liveText(this.model.text)) return false;
		this.lastDocSource = null;
		return true;
	}

	/** a .bib or other text file */
	get rawContent(): string {
		return this.model && !this.visualKind ? liveText(this.model.text) : '';
	}

	/** what is on disk as far as the writer knows */
	get diskBaseline(): string {
		return (this.path && this.deps.baselineOf?.(this.path)) ?? this.opened;
	}

	/** the live buffer for whichever kind is open */
	get buffer(): string {
		return hasVisualMode(this.kind) ? this.texSource : this.rawContent;
	}

	/** parses a stretch of the body as the open file was parsed; null for a kind the visual editor does not render */
	get regionParser(): RegionParser | null {
		const kind = this.kind;
		if (kind === 'md') return parseMarkdownRegion;
		if (kind === 'typ') return parseTypstRegion;
		if (kind !== 'tex') return null;
		const macros = this.deps.projectMacros?.() ?? '';
		const preamble = this.docMeta?.preamble ?? '';
		const scan = macros ? `${macros}\n${preamble}` : preamble;
		const table = this.docMeta?.table;
		return latexRegionParser(scan, table, () => $state.snapshot(table));
	}

	/** serialize the visual doc back to source in the open file's dialect, with where its runs
	 *  landed; the blocks in `afresh` written whole (see verifiedSerialize) */
	/** the file `doc` would be written as */
	textOf(doc: PMNode): string {
		return this.serializeFile(doc).text;
	}

	private serializeFile(doc: PMNode, afresh?: ReadonlySet<PMNode>): { text: string; map: SourceMap } {
		if (this.docMeta) return writeVisualFile(formatOf(this.kind), this.docMeta, doc, afresh);
		return { text: this.texSource, map: this.sourceMap };
	}

	/**
	 * The save check, run by the save pipeline before `content` goes to disk: when it is what the
	 * visual doc serialized to, it is parsed again and must show what the doc shows; failing that
	 * the changed blocks are written whole (see verifiedSerialize) and the buffers follow, so the
	 * source view shows what was saved. Null keeps the content: a source-mode edit is the truth as
	 * typed, and an edit made while the check ran gets a check of its own
	 */
	async verifyForWrite(path: string, content: string): Promise<string | null> {
		const reparse = this.deps.reparse;
		if (!reparse || !this.docMeta || !this.lastDoc || !hasVisualMode(this.kind)) return null;
		if (path !== this.path || content !== this.texSource || this.lastDocSource !== content) return null;
		const doc = this.lastDoc;
		const format = formatOf(this.kind);
		const shown = newVersionOf(doc);
		const verified = await verifiedSerialize({
			format,
			doc: shown.doc,
			first: { text: content, map: this.sourceMap },
			serialize: (d, afresh) => this.serializeFile(d, afresh),
			reparse: (text) => reparse(text, format)
		});
		if (!verified.checked) this.deps.noteSaveUnchecked?.(path);
		if (verified.rung === 0 || this.lastDoc !== doc || this.texSource !== content) return null;
		// the first serialization's map is already the editor's
		this.standOn(verified.text, verified.map === this.sourceMap ? verified.map : shown.toEditor(verified.map));
		if (verified.difference === null) return verified.text;
		// once a text: a save the editor could not snap after differs again from the same file
		const before = this.deps.baselineOf?.(path);
		if (before != null && this.keptBefore.get(path) !== before) {
			this.keptBefore.set(path, before);
			this.deps.keepVersionBefore?.(path, before);
		}
		this.deps.savedReadsOtherwise?.(verified.text, verified.difference);
		return verified.text;
	}

	/** display name: root-relative when we have a root, else just the basename */
	nameOf(root: string | null): string {
		if (!this.path) return '';
		return root ? relativeTo(root, this.path) : basename(this.path);
	}

	/** drop the open file's buffers. Per-file state must not leak into the next file. */
	close(): void {
		this.docMeta = null;
		this.visualDoc = null;
		this.lastDoc = null;
		this.lastDocSource = null;
		this.sourceMap = emptyMap();
		this.visualStale = false;
		this.model = null;
		this.modelPath = null;
		this.standalone = false;
		this.opened = '';
		this.path = null;
		this.encodingIssue = null;
		this.conflicted = false;
		this.binaryWarning = null;
	}

	/** install a .tex file's text; the visual doc is cleared and re-parsed separately */
	openTex(path: string, text: string, eol: Eol, issue: string | null = null): void {
		this.install(path, text, eol, issue, true);
	}

	/** install a non-.tex text file (.bib and friends), which has no visual representation */
	openRaw(path: string, text: string, eol: Eol, issue: string | null = null): void {
		this.install(path, text, eol, issue, false);
	}

	private install(path: string, text: string, eol: Eol, issue: string | null, visual: boolean): void {
		this.eol = eol;
		this.docMeta = null;
		this.visualDoc = null;
		this.lastDoc = null;
		this.lastDocSource = null;
		this.sourceMap = emptyMap();
		this.visualStale = false;
		this.path = path;
		this.opened = text;
		// a read-only file is never written, so it never shares the buffers' text
		const model = issue ? null : this.deps.textModel?.(path);
		this.model = model || standaloneText(text);
		this.modelPath = path;
		this.standalone = !model;
		this.visualKind = visual;
		this.encodingIssue = issue;
		this.conflicted = inMerge(path, text);
		this.binaryWarning = null;
	}

	/** image / binary / pdf: nothing to load, the viewer just needs the path */
	openOpaque(path: string): void {
		this.close();
		this.path = path;
	}

	/** the probe found bytes text never has: nothing is read until the user asks for it as text */
	openBinaryWarning(path: string, size: number): void {
		this.close();
		this.path = path;
		this.binaryWarning = { path, size };
	}

	/** the open file moved: the same editor goes on under the new path, with the text the buffers moved there; false
	 *  when the new name makes it another kind of file, which has to open afresh */
	retarget(to: string): boolean {
		if (!this.path || fileKind(to) !== fileKind(this.path)) return false;
		// the editor's own live doc, so the new path swaps no state in under the caret
		if (this.lastDoc && this.lastDocSource !== null) this.visualDoc = this.lastDoc;
		this.path = to;
		const model = this.encodingIssue ? null : this.deps.textModel?.(to);
		if (model) {
			this.model = model;
			this.modelPath = to;
			this.standalone = false;
		}
		return true;
	}

	/** the open file takes its shared text once the session has it: a guest's new file with what was typed meanwhile, or
	 *  a file the guest renamed, written under its old name until the host has moved it */
	bindModel(): void {
		if (!this.path || this.encodingIssue || !this.model || (!this.standalone && this.modelPath === this.path)) return;
		const model = this.deps.textModel?.(this.path);
		if (!model || (!this.standalone && model.text !== this.model.text)) return;
		const typed = this.model.text.toString();
		const standalone = this.standalone;
		this.model = model;
		this.modelPath = this.path;
		this.standalone = false;
		if (standalone && typed !== this.opened) model.write(typed, this.opened);
	}

	/** an edit goes into the file's text, which writes it on its own; `before` is the text the change was made to */
	private write(text: string, before?: string): void {
		if (this.encodingIssue) return;
		this.model?.write(text, before);
	}

	adoptParsed(parsed: ParsedLatexFile, source: string): void {
		const scans = parsed.scans ?? NO_SCANS;
		this.deps.adoptingText?.(source, scans.macros);
		this.docMeta = { preamble: parsed.preamble, postamble: parsed.postamble, hadDocumentEnv: parsed.hadDocumentEnv, table: parsed.table };
		this.visualDoc = parsed.doc;
		this.lastDoc = parsed.doc;
		this.standOn(source, parsed.map);
		this.visualStale = false;
		// the citation menu offers what this document's packages define, so it cannot put an
		// undefined command in the source. Merged, not replaced: the other features have owners.
		templateFeaturesStore.current = {
			...templateFeaturesStore.current,
			hyphenationLanguage: documentHyphenationLanguage(source),
			macros: scans.macros,
			registers: scans.registers,
			glossary: scans.glossary,
			citeAliases: scans.citeAliases
		};
		this.narrowMenus();
		this.nameCrossRefs();
		this.headEnvironments();
		this.offerInserts();
	}

	private offerInserts(): void {
		const preamble = this.docMeta?.preamble ?? null;
		const file = { kind: this.kind, preamble, definitions: (this.deps.projectMacros?.() ?? '') + (preamble ?? ''), source: this.texSource };
		void this.deps.offerInserts?.(file)?.then(() => this.offerInserts());
	}

	/** the menus offer what the preamble's packages define, read again from the preamble as it is once those load */
	private narrowMenus(): void {
		const preamble = this.docMeta?.preamble;
		if (preamble == null) return;
		const loaded = filePackagesNow(preamble);
		const typst = this.kind === 'typ' ? this.texSource : null;
		templateFeaturesStore.current = { ...templateFeaturesStore.current, ...packageFeatures(preamble, loaded, typst) };
		if (!loaded) void filePackages(preamble).then(() => this.narrowMenus());
	}

	private nameCrossRefs(): void {
		const preamble = this.docMeta?.preamble;
		if (preamble == null) return;
		const loaded = documentPackagesNow(preamble);
		const known = loaded && !isDegraded(loaded) ? loaded : undefined;
		const names = crossRefNamesFromPreamble(preamble, known);
		templateFeaturesStore.current = {
			...templateFeaturesStore.current,
			crossRefNames: names,
			bibliographyName: bibliographyName(preamble, known)
		};
		if (!loaded) void documentPackages(preamble).then(() => this.nameCrossRefs());
	}

	private headEnvironments(): void {
		const preamble = this.docMeta?.preamble;
		const doc = this.lastDoc ?? this.visualDoc;
		if (preamble == null || !doc) return;
		this.headNames = environmentNamesIn(doc);
		const loaded = documentPackagesNow(preamble);
		const usable = loaded && !isDegraded(loaded) ? loaded : undefined;
		const heads = environmentHeadsFor((this.deps.projectMacros?.() ?? '') + preamble, this.headNames, usable);
		templateFeaturesStore.current = { ...templateFeaturesStore.current, environmentHeads: heads };
		if (!loaded) void documentPackages(preamble).then(() => this.headEnvironments());
	}

	/** a visual edit serializes straight into texSource, then saves */
	onVisualChange(doc: PMNode): void {
		if (!this.docMeta || this.visualStale) return;
		const shown = this.lastDoc;
		this.lastDoc = doc;
		const before = this.texSource;
		this.deps.beforeLocalEdit?.();
		const { text, map } = this.serializeFile(doc);
		if (misreadBuild(doc, shown, before, text)) return;
		const recorded = noteRecordedSuggestions(formatOf(this.kind), this.docMeta, doc, { text, map });
		this.write(text, before);
		this.standOn(text, map);
		if (!recorded) rebuildAfterEdit(doc, before, { text, map, meta: this.docMeta, parse: this.regionParser }, null);
		// an environment inserted in the editor (a proof) takes its printed head as one read from the file does
		if ([...environmentNamesIn(doc)].some((name) => !this.headNames.has(name))) this.headEnvironments();
		// nodeviews settling on load (or an edit undone back to the saved bytes) fire a docChanged
		// transaction that serializes right back to disk: that isn't an unsaved change, and the
		// writer leaves a text equal to disk alone
		isDirty.current = text !== this.diskBaseline;
		if (!isDirty.current) return;
		this.deps.noteLocalEdit();
		this.deps.clearPendingAnchor();
	}

	/** the text the document stands for, and its map */
	private standOn(text: string, map: SourceMap): void {
		this.sourceMap = mapOfText(map, text);
		this.lastDocSource = text;
	}

	/** the live doc after a parse of `text` was patched into it, with the parse's file parts and map */
	adoptPatched(parsed: ParsedLatexFile, liveDoc: PMNode, text: string): void {
		this.docMeta = { preamble: parsed.preamble, postamble: parsed.postamble, hadDocumentEnv: parsed.hadDocumentEnv, table: parsed.table };
		// reference handshake: the editor sees its own live doc and skips the state swap
		this.visualDoc = liveDoc;
		this.lastDoc = liveDoc;
		// the patched doc was made from `text`, so what it writes differently is a change to that text
		if (liveDoc.eq(parsed.doc)) this.standOn(text, parsed.map);
		else this.restate(liveDoc);
		this.offerInserts();
	}

	/** a doc patched in from a collaborator's change that is not the parse's own: its map is of the text
	 *  it writes, and text other than the shared one is an edit of its own */
	restate(doc: PMNode): void {
		if (!this.docMeta) return;
		const before = this.texSource;
		const { text, map } = this.serializeFile(doc);
		this.standOn(text, map);
		if (text === before) return;
		this.write(text, before);
		isDirty.current = true;
	}

	editFrontmatter(span: PreambleSpan, inner: string): void {
		this.editPreamble((preamble) => replacePreambleSpan(preamble, span, inner));
	}

	editPreamble(edit: (preamble: string, table: ParsedLatexFile['table']) => string): void {
		if (!this.docMeta || !this.lastDoc || this.kind !== 'tex') return; // \title/\author is LaTeX-only
		const edited = edit(this.docMeta.preamble, this.docMeta.table);
		if (edited === this.docMeta.preamble) return;
		this.docMeta = { ...this.docMeta, preamble: edited };
		const before = this.texSource;
		const { text, map } = this.serializeFile(this.lastDoc);
		this.write(text, before);
		this.standOn(text, map);
		isDirty.current = true;
		this.offerInserts();
	}

	/** a source edit, the file's whole text as the editor has it */
	onTexInput(v: string): void {
		this.lastDocSource = null;
		this.write(v);
		isDirty.current = true;
	}

	onRawInput(v: string): void {
		this.write(v);
		isDirty.current = true;
	}

	/** text arriving from outside the editor - a merge in a terminal, Sync's Combine - that holds
	 *  marked places sends the file to the source editor as opening it would */
	noteConflicts(text: string): void {
		if (hasConflictMarkers(text)) this.conflicted = true;
	}

	/** once every place is chosen, the author may take the file back to the visual editor */
	leaveConflicts(): boolean {
		if (this.conflictsLeft || this.strayMarkers) return false;
		this.conflicted = false;
		return true;
	}

	/** replace the whole source (formatter, history step) and re-derive the views */
	replaceSource(text: string): void {
		const before = this.texSource;
		this.lastDocSource = null;
		this.write(text, before);
		this.noteConflicts(text);
		isDirty.current = true;
		if (this.deps.isVisualMode()) this.deps.rebuildVisual();
	}

	/** Ctrl/Cmd+S: write now instead of after the autosave delay; image and binary kinds have nothing to write */
	save(force = false): void {
		if (!this.path) return;
		if (this.encodingIssue) return;
		if (hasVisualMode(this.kind) || isRawTextKind(this.kind)) this.deps.writeNow(this.path, force);
	}
}
