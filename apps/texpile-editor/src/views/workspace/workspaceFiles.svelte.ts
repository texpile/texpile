// The workspace's file-management wiring: tree rescans, create/rename/delete/move ops,
// starter templates, the folder lifecycle, the main-file choice, and the repoint-references
// offer after a rename.
import { onePane } from '$lib/workspace/onePane.svelte';
import { untrack } from 'svelte';
import { capsOf } from '$lib/workspace/fileMode.svelte';
import { addLocalHistory, moveLocalHistory } from '$lib/workspace/localHistory/localHistory.svelte';
import { fromLf } from '$lib/workspace/edits/lineEndings';
import { StarterActions } from '$lib/workspace/starterActions.svelte';
import { TreeOps } from '$lib/workspace/treeOps';
import { FolderLifecycle } from '$lib/workspace/folderLifecycle';
import { MainFilePrompt } from '$lib/workspace/mainFilePrompt.svelte';
import { refreshTree as refreshTreeState, refreshScm as refreshScmState } from '$lib/workspace/treeRefresh';
import { scanRenamedRefs, applyRefUpdate, type RefUpdate } from '$lib/workspace/refUpdate';
import { workspaceRoot, texFiles, mainFile, setMainFile, isDirty } from '$lib/workspace/workspaceStore';
import { projectConfigSync as projectConfig, compileConfig } from '$lib/workspace/projectConfigSync.svelte';
import { gatherProjectMacros } from '$lib/workspace/project';
import { loadReferences } from '$lib/workspace/citations';
import { readCitationsThrough } from '$lib/workspace/document/citedKeys';
import { insertIncludeAtCursor, insertTypstIncludeAtCursor } from '$lib/workspace/editorCommands';
import { retargetFileStamp } from '$lib/files/service/fileStamp';
import { scmDraftFor } from '$lib/workspace/scm/actions/scmDraft.svelte';
import { openFile } from '$lib/workspace/workspaceStore';
import { confirmAsk } from '$lib/modals/confirm.svelte';
import { m } from '$lib/paraglide/messages';
import { samePath, type TreeEntry } from '$lib/workspace/fileSystem';
import type { WorkspaceProvider } from '$lib/workspace/workspaceProvider';
import type { EditSession } from '$lib/collab/editSession';
import type { DocumentBuffer, FileKind } from '$lib/workspace/documentBuffer.svelte';
import type { ViewModeSwitch } from '$lib/workspace/viewModeSwitch.svelte';
import type { PaneLayout } from '$lib/workspace/paneLayout.svelte';
import type { DraftController } from '$lib/draft/draftController.svelte';
import type { CompilePipeline } from '$lib/workspace/compilePipeline.svelte';
import type { FileWriter } from '$lib/buffers/fileWriter';
import { changeTextNow } from '$lib/buffers/textNow';
import { fileService } from '$lib/files/service/fileService';

type FilesDeps = {
	provider: WorkspaceProvider;
	session: () => EditSession;
	doc: DocumentBuffer;
	modes: ViewModeSwitch;
	kind: () => FileKind;
	hostMode: () => boolean;
	canTrash: () => boolean;
	layout: () => PaneLayout;
	compiler: () => CompilePipeline;
	saver: () => FileWriter;
	/** a held draft compile releases when the main-file prompt settles */
	draft: () => DraftController;
	typstProject: () => boolean;
	commentsFileMoved: (from: string, to: string) => void;
	retargetOpenFile: (from: string, to: string) => void;
	confirmLeaveUnsaved: () => Promise<boolean>;
	setProjectMacros: (macros: string) => void;
	rebuildVisual: () => void;
	resetTerminals: () => void;
};

export class WorkspaceFiles {
	// lets the header's New file/folder buttons trigger the tree's inline create input
	fileTreeRef = $state<{ newAtRoot: (type: 'file' | 'dir' | 'include', defaultName?: string) => void; isEditing: () => boolean }>();
	// after a rename/move, find \includegraphics/\input across the project's .tex files
	// that pointed at the file (AST-based) and offer to repoint them
	pendingRefUpdate = $state<RefUpdate | null>(null);

	// like the file tree's "Set as main file" (star badge included).
	// Tri-state: null = unresolved for the current folder; the modal never auto-opens on
	// null, so it can't flash while initProject is still scanning. Storage is consulted
	// SYNCHRONOUSLY on folder open (resolve) - a folder with a saved choice is confirmed
	// before the first render.
	readonly mainPrompt: MainFilePrompt;
	readonly starters: StarterActions;
	readonly treeOps: TreeOps;
	readonly folder: FolderLifecycle;

	// treeRoot is the root the tree on screen currently reflects; plain, not $state, so
	// recording it cannot retrigger the root-follow effect below.
	private treeRoot: string | null = null;

	constructor(private d: FilesDeps) {
		const { provider } = d;
		this.mainPrompt = new MainFilePrompt({
			loadExistingPdf: () => void d.compiler().loadExistingPdf(),
			setProjectMacros: d.setProjectMacros,
			releaseHeldDraftCompile: () => d.draft().compileHeld()
		});
		// starter templates + file import live in lib/workspace/starterActions.svelte.ts
		this.starters = new StarterActions({
			loadRefs: (root) => this.loadRefs(root),
			refreshTree: () => this.refreshTree(),
			createEntry: (root, name, type) => this.treeOps.create(root, name, type)
		});
		// create/rename/delete/move/import/copy live in lib/workspace/treeOps.ts
		this.treeOps = new TreeOps({
			create: (p, type, content) => fileService.create(p, type, content),
			remove: (p) => fileService.remove(p),
			rename: (from, to) => fileService.rename(from, to),
			copy: (from, to) => fileService.copy(from, to),
			// only the disk provider can park a deleted entry somewhere it can be fetched back from; a
			// guest gets neither, and TreeOps then records no history rather than offering an undo it
			// cannot honour
			trash: (p, dir) => fileService.trash(p, dir),
			restore: (from, to) => fileService.restore(from, to),
			supportsTrash: d.canTrash,
			writeBinary: (p, blob) => fileService.writeBinary(p, blob),
			stat: (p) => fileService.stat(p),
			refreshTree: () => this.refreshTree(),
			loadRefs: (root) => this.loadRefs(root),
			// source-mode users write their own preamble (the editor's ghost offers the skeleton);
			// visual mode has no ghost and no way to write a preamble, so it gets one up front
			wantsStarter: () => d.modes.mode !== 'source',
			isTypstProject: d.typstProject,
			insertIncludeAtCursor: (path) => this.insertInclude(path),
			afterRename: (oldPath, newPath) => void this.afterRename(oldPath, newPath),
			// comment threads follow the file, on user gestures AND on undo/redo replays (which skip
			// afterRename because it prompts). Writes a `move` event to the log - see fileMoved.
			afterPathMoved: (from, to) => {
				d.retargetOpenFile(from, to);
				d.commentsFileMoved(from, to);
				void moveLocalHistory(from, to, (p) => fileService.readText(p)); // and so does its Local History
				const root = workspaceRoot.current;
				if (root) scmDraftFor(root).moved(from, to); // and whether Source Control leaves it out
			},
			retargetPendingSave: (from, to) => {
				d.saver().retarget(from, to);
				retargetFileStamp(from, to); // the guard's stamp must follow the rename too
			},
			forgetBuffers: (path) => d.saver().dropUnder(path),
			keepUnwritten: async (files) => {
				for (const f of files) {
					await addLocalHistory(f.path, f.text, 'deleted');
					await fileService.writeText(f.path, fromLf(f.text, f.eol));
				}
			},
			confirmReplace: (name) => confirmAsk(m.filetree_confirm_replace({ name }), { confirmLabel: m.filetree_replace(), danger: true }),
			// the full set-main flow (store + config.json + macros + visual re-derive), so a renamed
			// main behaves exactly as if the user had starred the new path themselves
			retargetMainFile: (next) => void this.applyMainFile(next)
		});
		this.folder = new FolderLifecycle({
			scanTexFiles: async (root) => ({ root, files: await fileService.scanTexFiles(root) }),
			confirmLeaveUnsaved: () => d.confirmLeaveUnsaved(),
			flushSavesAndWait: () => d.saver().flushAndWait(),
			sessionActive: () => d.session().active,
			endSession: () => d.session().end(),
			hostMode: d.hostMode,
			refreshTree: () => this.refreshTree(),
			loadRefs: (root) => this.loadRefs(root),
			resolveMainConfirm: (root) => this.mainPrompt.resolve(root),
			setMainConfirmed: (v) => (this.mainPrompt.confirmed = v),
			loadExistingPdf: () => void d.compiler().loadExistingPdf(),
			setProjectMacros: d.setProjectMacros,
			resetTerminals: d.resetTerminals
		});

		// before the scan below: a guest's 'session' root read through the disk lists nothing
		$effect(() => fileService.use(provider));
		// The tree FOLLOWS the root. It used to be rescanned only where a folder was opened through
		// FolderLifecycle, but the root is also set straight from main's IPC handlers in App.svelte --
		// session restore, Open Folder in New Window, and an OS "open with" on a .tex file. Those set
		// texFiles and the active file but never the tree, so the explorer went on showing the folder
		// before it. Reacting to the root covers every route in and any route added later.
		// No double scan on the FolderLifecycle path: it awaits refreshTree itself, which records
		// treeRoot, so by the time this runs the root already matches and it stands down.
		$effect(() => {
			const root = workspaceRoot.current;
			if (!root || root === this.treeRoot) return;
			void this.refreshTree();
		});
		// A main file that IS set answers the question this prompt exists to ask, whoever set it - the
		// tree, .texpile/config.json, MCP, a starter. Tracking "confirmed" separately let the two drift:
		// config.json is adopted in its own effect, so on a project whose config names a main it could
		// land AFTER initProject had already recorded "not confirmed", leaving a starred main that still
		// opened the picker on the first compile. Same symptom as the detection bug, different cause.
		$effect(() => {
			if (mainFile.current) this.mainPrompt.confirmed = true;
		});
		// a Typst main names the Hayagriva bibliography whose keys the @ picker offers
		$effect(() => {
			const main = mainFile.current;
			const root = untrack(() => workspaceRoot.current);
			if (root && main && /\.typ$/i.test(main)) untrack(() => void this.loadRefs(root));
		});
		// live mode compiles on its own as soon as the pane is open; surface the question then.
		// Strictly `=== false`: null means initProject is still resolving, never a modal.
		$effect(() => {
			const wants =
				compileConfig.current.latex.liveMode &&
				d.layout().pdfPaneOpen &&
				!d.draft().paused &&
				!!workspaceRoot.current &&
				texFiles.current.length > 1;
			if (wants && this.mainPrompt.confirmed === false && !this.mainPrompt.open) void this.mainPrompt.prompt();
		});
	}

	// citations read through the provider too, so guest sessions resolve \cite keys from the shared doc
	loadRefs(root: string) {
		// a lone file's folder is no project: none of its .bib files are this document's (and it may be Downloads)
		const project = capsOf(this.d.provider).project;
		const through = {
			scan: (r: string, e: string[]) => (project ? fileService.scanFiles(r, e) : Promise.resolve([])),
			read: (p: string) => fileService.readText(p)
		};
		// and so do the bibliography editor's reads of what the documents cite
		readCitationsThrough(through);
		return loadReferences(root, through, mainFile.current);
	}

	// tree rescan + manifest sync + git refresh live in lib/workspace/treeRefresh.ts
	async refreshTree(): Promise<void> {
		this.treeRoot = workspaceRoot.current;
		await refreshTreeState({
			provider: this.d.provider,
			session: this.d.session(),
			isEditingTree: () => !!this.fileTreeRef?.isEditing?.(),
			detachGone: (path) => this.treeOps.detachDeleted(path)
		});
	}

	refreshScm(): void {
		refreshScmState(this.d.provider);
	}

	openEntry(entry: TreeEntry): void {
		if (entry.type !== 'file') return;
		onePane.show('editor');
		openFile(entry.path);
	}

	/** File menu "New": inline create in the tree, pre-named for the chosen type */
	newFileOfType(ext?: string): void {
		this.d.layout().sidebarOpen = true;
		this.fileTreeRef?.newAtRoot('file', this.starters.newFileName(ext));
	}

	/** the file tree's star: clicking the current main again clears it */
	toggleMainFile(path: string): Promise<void> {
		const main = mainFile.current;
		return this.applyMainFile(main && samePath(main, path) ? null : path);
	}

	// persist the new main file, re-gather macros, and re-derive the open visual doc from
	// doc.texSource so the newly resolved command signatures take effect immediately.
	// Takes the value to APPLY, not the file that was clicked: the toggle belongs to the click, and
	// an MCP caller naming the file that is already main must not have it cleared out from under them.
	async applyMainFile(next: string | null): Promise<void> {
		const root = workspaceRoot.current;
		if (!root) return;
		setMainFile(root, next);
		// the main file is the project's, not this machine's: out to .texpile/config.json
		void projectConfig.save(root);
		this.mainPrompt.confirmed = true; // an explicit choice (set or clear) settles the first-compile question
		void this.d.compiler().loadExistingPdf(); // the main file changed -> its expected PDF did too
		this.d.setProjectMacros(next ? await gatherProjectMacros(next, root) : '');
		if (workspaceRoot.current !== root) return;
		if (this.d.doc.path && this.d.kind() === 'tex' && this.d.modes.mode === 'visual') this.d.rebuildVisual();
	}

	insertInclude(newFilePath: string) {
		return this.d.typstProject()
			? insertTypstIncludeAtCursor(newFilePath, this.d.doc.path)
			: insertIncludeAtCursor(newFilePath, this.d.doc.path, this.d.modes.mode === 'visual');
	}

	private refUpdateDeps() {
		const { doc, modes } = this.d;
		return {
			getLoadedPath: () => doc.path,
			getSourceText: () => doc.texSource,
			loadedReadOnly: () => !!doc.encodingIssue,
			setSourceText: (t: string) => doc.onTexInput(t),
			readSource: (p: string) => fileService.readSource(p),
			scanFiles: async (exts: string[]) => (await fileService.scanFiles(workspaceRoot.current ?? '', exts)).map((f) => f.path),
			writeText: (p: string, content: string) => changeTextNow(p, () => content),
			onActiveFileEdited: () => {
				if (modes.mode === 'visual') this.d.rebuildVisual();
				isDirty.current = true;
				if (doc.path) this.d.session().edit(doc.path, doc.texSource);
			}
		};
	}

	async afterRename(oldPath: string, newPath: string): Promise<void> {
		this.pendingRefUpdate = await scanRenamedRefs(oldPath, newPath, this.refUpdateDeps());
	}

	async applyPendingRefUpdate(): Promise<void> {
		const u = this.pendingRefUpdate;
		this.pendingRefUpdate = null;
		if (u) await applyRefUpdate(u, this.refUpdateDeps());
	}
}
