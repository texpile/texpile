// Renderer end of the MCP tools: answering requests main cannot serve from its state cache, steering the
// view included. The comment tools (mcpComments.ts) write the comment log only; the one
// change to a document is suggest_edit (mcpSuggestEdit.ts), which lands as a suggestion.
import { memoryFiles } from '$lib/files/service/memoryFiles';
import { browser } from '$lib/runtime';
import { fileMode } from './fileMode.svelte';
import { workspaceRoot, isDirty, mainFile, texFiles, effectiveCompileFormat } from './workspaceStore';
import { isGitRepo, refreshGitStatus } from './scm/gitStore';
import { compileLog } from '$lib/stores/compileLogStore';
import { compileConfig, projectConfigSync } from './projectConfigSync.svelte';
import { compileLane } from './compileLane';
import { relativeTo, samePath } from './fileSystem';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { viewing } from '$lib/comments/activeSuggestions.svelte';
import { inOpenTree, resolveInWorkspace } from './mcpWorkspacePath';
import {
	addCommentPayload,
	commentsPayload,
	decideSuggestionPayload,
	reanchorCommentPayload,
	replyCommentPayload,
	resolveCommentPayload,
	type McpCommentDeps
} from './mcpComments';
import { suggestEditPayload } from './mcpSuggestEdit';
import { problemsPayload } from '$lib/problems/mcpProblems';
import {
	compileBaseDir,
	compileOutDir,
	detectEngine,
	expectedLogPath,
	expectedPdfPath,
	outputPathIssue,
	sanitizeOutputDir,
	usesLatexmk,
	withOutputDir
} from './compileCommand';

export type McpCommandDeps = {
	/** the open file's absolute path */
	getLoadedPath(): string | null;
	/** the live buffer for whichever kind is open */
	getBuffer(): string;
	/** open a file (already resolved to absolute) without changing view mode */
	openFile(abs: string): void;
	/** open at a 1-based line; switches to Source, where a line number is meaningful */
	openFileAtLine(abs: string, line: number): void;
	/** opens a comparison tab of the open file against git HEAD */
	showDiff(): void;
	setViewMode(mode: 'visual' | 'source'): void;
	/** the mode actually in effect, so a refused switch can be reported instead of assumed */
	getViewMode(): 'visual' | 'source';
	/** forward SyncTeX: move the PDF pane to where a source line renders */
	syncToLine(line: number): void;
	/** run the project's configured compile, exactly as the toolbar button does */
	runCompile(): void;
	/** set (or, with null, clear) the project's main file. Explicit, never a toggle. */
	setMainFile(abs: string | null): Promise<void>;
	/** a run is dispatched and not yet known to have finished, so the published log predates it */
	isCompiling(): boolean;
	/** the compile command in effect for this folder, with {main} still unexpanded */
	getCompileCommand(): string;
	/** persist a command and/or the folder's PDF/log overrides; both optional, see applyCommand */
	applyCompile(command?: string, outputs?: { pdf?: string; log?: string }): void;
	/** the review-comment tools; see mcpComments.ts */
	comments: McpCommentDeps;
};

type NativeMcp = {
	onMcpRequest?: (cb: (req: { id: number; kind: string; args?: Record<string, unknown> }) => void) => () => void;
	mcpRespond?: (id: number, payload: unknown) => void;
};
function nativeBridge(): NativeMcp | undefined {
	if (!browser) return undefined;
	return (window as unknown as { texpileNative?: NativeMcp }).texpileNative;
}

/** cap: a whole compile's warnings can run to hundreds, and an agent needs the first ones, not all */
const MAX_DIAGNOSTICS = 50;

function unsavedPayload(deps: McpCommandDeps) {
	const path = deps.getLoadedPath();
	const root = workspaceRoot.current;
	// the open file, the one an agent is told to check before writing. Clean means disk is
	// authoritative, and saying so explicitly is more useful than an empty string the agent has
	// to guess about.
	function rel(p: string): string {
		return root ? relativeTo(root, p) : p;
	}
	// every other file whose text the disk does not have: an agent writing one of them merges into it
	const others = collabHost
		.unsavedFiles()
		.filter((f) => !path || !samePath(f.path, path))
		.map((f) => ({ path: rel(f.path), content: f.text }));
	if (!path || !isDirty.current) return { dirty: false, content: null, path: path && rel(path), others };
	return { dirty: true, path: rel(path), content: deps.getBuffer(), others };
}

/** ISO stamp of the log the published diagnostics were parsed from; null before any compile */
function publishedAt(): string | null {
	const log = compileLog.current;
	return log ? new Date(log.updatedAt).toISOString() : null;
}

function diagnosticsPayload(deps: McpCommandDeps) {
	const log = compileLog.current;
	// THE field this tool turns on. `compile` returns the moment it dispatches, and the log is only
	// republished once it has settled seconds later - so an agent polling in between reads the
	// PREVIOUS run's numbers with nothing marking them as such. Errors seldom differ between two runs
	// and so looked right; the page count did differ, and was where it showed.
	const compiling = deps.isCompiling();
	// how trustworthy compiling:false is. With the completion marker on, the end comes from the
	// shell reporting the command exited; with it off, it is inferred from the log going quiet and
	// can fire during a long between-pass pause (biber, on-the-fly package installs).
	const endSignal = compileConfig.current.completionMarker ? 'shell-exit' : 'log-quiet';
	// the live engine and the Typst preview publish here after each pass of their own, and neither has a run to wait on
	const mode = compileLane();
	if (!log) return { compiled: false, compiling, endSignal, mode, errors: [], warnings: [] };
	const parsedLog = log;
	const root = workspaceRoot.current;
	function trim(list: typeof parsedLog.errors) {
		return list.slice(0, MAX_DIAGNOSTICS).map((e) => ({ message: e.message, file: e.file ?? null, line: e.line ?? null }));
	}
	return {
		compiled: true,
		compiling,
		endSignal,
		mode,
		status: parsedLog.status,
		// which log this describes and when it was written. everything below - the counts, and
		// status.pages especially - belongs to THAT run, not necessarily the last one the user watched
		// a remote compile's log is held in the app, with no file to read
		logPath: memoryFiles.has(parsedLog.logPath) ? null : root ? relativeTo(root, parsedLog.logPath) : parsedLog.logPath,
		logWrittenAt: publishedAt(),
		// so a truncated list does not read as "that was all of them"
		errorCount: parsedLog.errors.length,
		warningCount: parsedLog.warnings.length,
		errors: trim(parsedLog.errors),
		warnings: trim(parsedLog.warnings)
	};
}

async function loadedNow(deps: McpCommandDeps, abs: string, ms = 5000): Promise<boolean> {
	for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50)))
		if (samePath(deps.getLoadedPath() ?? '', abs)) return true;
	return false;
}

/**
 * Switching mode can be REFUSED, so this reports what actually happened instead of assuming.
 * isGitRepo is probed at launch, so a repo created since leaves it stale; diff checks again before giving up.
 */
async function viewModePayload(deps: McpCommandDeps, mode: unknown) {
	if (mode !== 'visual' && mode !== 'source' && mode !== 'diff') return { ok: false, reason: 'unknown mode', viewMode: deps.getViewMode() };
	if (mode === 'diff') {
		if (!deps.getLoadedPath()) return { ok: false, reason: 'no file is open', viewMode: deps.getViewMode() };
		const root = workspaceRoot.current;
		if (root && !isGitRepo.current) await refreshGitStatus(root);
		if (!isGitRepo.current)
			return {
				ok: false,
				reason: 'this workspace is not a git repository, so there is nothing to diff against',
				viewMode: deps.getViewMode()
			};
		// diff is a comparison tab beside the file, shown in the mode the window is in
		deps.showDiff();
		return { ok: true, opened: 'comparison tab', viewMode: deps.getViewMode() };
	}
	deps.setViewMode(mode);
	const now = deps.getViewMode();
	return now === mode ? { ok: true, viewMode: now } : { ok: false, reason: 'the editor refused the switch', viewMode: now };
}

/**
 * Set the main file, or clear it when `path` is omitted. Refusable, so it reports what happened:
 * naming a file outside the workspace, or one that is not a .tex/.typ, changes nothing and says why.
 *
 * The extension check is the point of this rather than a bare setMainFile(). The main file drives
 * the compile and the project-wide macro scan, and pointing it at a .bib or an image gives every
 * later compile a failure whose cause is nowhere near where it surfaces.
 */
async function mainFilePayload(deps: McpCommandDeps, path: unknown) {
	const root = workspaceRoot.current;
	if (!root) return { ok: false, reason: 'no folder is open' };
	const rel = typeof path === 'string' && path ? path : null;
	if (!rel) {
		await deps.setMainFile(null);
		return { ok: true, mainFile: null, cleared: true };
	}
	const abs = resolveInWorkspace(rel);
	if (!abs) return { ok: false, reason: 'path is outside this workspace', mainFile: relOrNull(root) };
	// Must name a .tex or .typ file that is actually THERE. resolveInWorkspace only contains the
	// path, and deliberately does not check existence - a bad main file is written to localStorage
	// and then surfaces as a compile failure with no visible connection to the tool call that
	// caused it. .tex is matched against the scanned list (extension check for free); .typ against
	// the open tree, since the scan is .tex-only. Setting a .typ main flips the Auto compile
	// format to Typst, same as the file tree's "Set as main file".
	const known = texFiles.current.find((f) => samePath(f.path, abs));
	const typOk = !known && /\.typ$/i.test(abs) && inOpenTree(abs);
	if (!known && !typOk)
		return {
			ok: false,
			reason: 'no such .tex or .typ file in this workspace - get_editor_state lists what is open',
			mainFile: relOrNull(root)
		};
	await deps.setMainFile(known ? known.path : abs);
	return { ok: true, mainFile: relOrNull(root), cleared: false };
}

/** the main file as the caller sees paths: workspace-relative, or null when none is set */
function relOrNull(root: string): string | null {
	const m = mainFile.current;
	return m ? relativeTo(root, m) : null;
}

/**
 * Everything about where this project's build goes and comes from, in one reply.
 *
 * pdfPath/logPath are the RESOLVED paths - the ones the preview pane and the log parser actually
 * watch, after a manual override has had its say - rather than what the command implies. In a
 * monorepo those are routinely not the same thing, and reporting the derivation instead of the
 * result is how a caller ends up confidently reading a PDF nobody is looking at.
 */
function compileConfigPayload(deps: McpCommandDeps) {
	const root = workspaceRoot.current;
	const cmd = deps.getCompileCommand();
	const main = mainFile.current;
	const format = effectiveCompileFormat(main);
	const ov = compileConfig.current[format].outputs;
	const mode = compileLane();
	function rel(p: string | null) {
		return p && root ? relativeTo(root, p) : p;
	}
	const draftBase = mode === 'live' ? compileBaseDir(cmd, root, main) : null;
	return {
		command: cmd,
		// the typesetter in effect, from the main file's extension and nothing else. Change it by
		// setting a .typ or .tex main file; there is no override, because typst cannot build a .tex
		// and latex cannot build a .typ.
		format,
		engine: detectEngine(cmd),
		latexmk: usesLatexmk(cmd),
		outputDir: compileOutDir(cmd),
		mainFile: main ? rel(main) : null,
		// the live engine builds in _draft beside the main file's base; the Typst preview writes no PDF
		pdfPath: draftBase
			? rel(`${draftBase}/_draft/draft.pdf`)
			: mode === 'typst-preview' || mode === 'remote'
				? null
				: rel(expectedPdfPath(cmd, root, main, ov.pdf)),
		logPath: mode === 'terminal' ? rel(expectedLogPath(cmd, root, main, ov)) : null,
		// null rather than absent, so "no override, this was detected" is distinguishable from
		// "an override happens to match what would have been detected"
		overrides: { pdf: ov.pdf ?? null, log: ov.log ?? null },
		mode
	};
}

/** live mode for a LaTeX main, the Typst preview for a .typ main: the switches in the compile settings */
function livePreviewPayload(on: unknown) {
	const root = workspaceRoot.current;
	if (!root) return { ok: false, reason: 'no folder is open' };
	if (typeof on !== 'boolean') return { ok: false, reason: 'on must be true or false' };
	if (effectiveCompileFormat(mainFile.current) === 'typst') projectConfigSync.setTypstPreview(root, on);
	else if (on && collabHost.active) return { ok: false, reason: 'live mode is off while this window hosts a shared session' };
	else projectConfigSync.setLiveMode(root, on);
	return { ok: true, mode: compileLane() };
}

/**
 * Retarget the build: the output directory, and/or where the viewer reads the PDF and log.
 *
 * The only tool that reaches a shell command line, and the validation here is what earns that. The output
 * directory is spliced into a shell command line, so it goes through sanitizeOutputDir and can
 * only ever name a place; the PDF/log overrides are never executed at all, only read, so they only
 * have to be single real files of the right kind.
 */
function setOutputPathsPayload(deps: McpCommandDeps, a: Record<string, unknown>) {
	const root = workspaceRoot.current;
	if (!root) return { ok: false, reason: 'no folder is open' };
	function str(v: unknown) {
		return typeof v === 'string' ? v : undefined;
	}
	const outputDir = str(a.outputDir);
	const pdf = str(a.pdf);
	const log = str(a.log);
	if (outputDir === undefined && pdf === undefined && log === undefined)
		return { ok: false, reason: 'nothing to change: pass outputDir, pdf, or log' };

	let command: string | undefined;
	if (outputDir !== undefined) {
		const safe = sanitizeOutputDir(outputDir);
		if (!safe)
			return {
				ok: false,
				reason:
					'outputDir must be a plain directory path (letters, digits, . _ - / and spaces). It is spliced into a shell command, so quotes and shell metacharacters are refused.'
			};
		command = withOutputDir(deps.getCompileCommand(), safe);
	}
	// blank clears an override; anything else must be one real file of the right kind
	for (const [v, ext, name] of [
		[pdf, '.pdf', 'pdf'],
		[log, '.log', 'log']
	] as const) {
		if (v === undefined || !v.trim()) continue;
		const issue = outputPathIssue(v, ext);
		if (issue === 'has-token') return { ok: false, reason: `${name} is a literal file path, so {main} and other tokens are not expanded` };
		if (issue === 'wrong-ext') return { ok: false, reason: `${name} must name a single ${ext} file` };
	}

	deps.applyCompile(command, pdf === undefined && log === undefined ? undefined : { pdf, log });
	return { ok: true, ...compileConfigPayload(deps) };
}

function openFilePayload(deps: McpCommandDeps, path: unknown, line: unknown) {
	const rel = typeof path === 'string' ? path : '';
	const abs = resolveInWorkspace(rel);
	if (!abs) return { ok: false, reason: 'path is outside this workspace' };
	if (!inOpenTree(abs)) return { ok: false, reason: 'no such file in this workspace' };
	const at = typeof line === 'number' && line > 0 ? Math.floor(line) : null;
	if (at) deps.openFileAtLine(abs, at);
	else deps.openFile(abs);
	return { ok: true, opened: rel, line: at, switchedToSource: at !== null };
}

function syncTexPayload(deps: McpCommandDeps, line: unknown) {
	const n = Number(line);
	if (!Number.isInteger(n) || n < 1) return { ok: false, reason: 'line must be a positive integer' };
	const path = deps.getLoadedPath();
	if (!path) return { ok: false, reason: 'no file is open' };
	if (!/\.(tex|typ)$/i.test(path)) return { ok: false, reason: 'only .tex and .typ files have an output to sync to' };
	// Needs a compiled PDF with a .synctex to resolve against, and the pane opens itself. Failure is
	// reported by SyncTexNav through its own toast rather than surfacing here, so this only confirms
	// the request was dispatched.
	deps.syncToLine(n);
	return { ok: true, line: n };
}

/** wire the MCP request/command channels; returns the detach function */
// a lone file is no project: nothing that reads or changes the folder around it, or compiles it
const PROJECT_REQUESTS = new Set(['open_file', 'set_output_paths', 'main_file', 'compile', 'show_diff', 'live_preview']);

const COMPILE_NOTES = {
	live: 'Live mode: no terminal and no compile command. The live engine recompiles on its own as files change, and this asked it for a full pass. Its diagnostics reach get_diagnostics as each pass ends, and compiling stays false; the PDF is the pdfPath get_compile_config reports.',
	'typst-preview':
		'Typst preview: this opened the Preview pane, which renders on every change through tinymist. Nothing runs to an end and no PDF is written; get_diagnostics holds the current problems.',
	remote:
		'Remote mode: this folder mirrors an online project, which compiles it there. Poll get_diagnostics until compiling is false. The PDF shows in the preview and the log is read into get_diagnostics; neither is written to the folder.',
	terminal:
		'Terminal mode: runs the configured compile command in the Compile shell. Poll get_diagnostics until compiling is false; that same reply already contains the results of this run (even when latexmk found the build up to date and re-ran nothing).'
} as const;
const LONE_FILE = 'a single file is open in this window, not a folder: open it in a workspace first';
// what the window's own editors refuse while it is read-only
const EDIT_REQUESTS = new Set(['suggest_edit', 'suggestion_decide', 'comment_add', 'comment_reply', 'comment_resolve', 'comment_reanchor']);
const VIEWING = 'the window is in Viewing, which locks editing and comments. Ask the user to switch to Editing or Suggesting';
const READ_ONLY = 'this project is read-only for this account';

export function attachMcpCommands(deps: McpCommandDeps): () => void {
	const api = nativeBridge();
	const offRequest = api?.onMcpRequest?.((req) => {
		const a = req.args ?? {};
		function reply(payload: unknown) {
			return api?.mcpRespond?.(req.id, payload);
		}
		if (fileMode.current && (PROJECT_REQUESTS.has(req.kind) || (req.kind === 'view_mode' && a.mode === 'diff')))
			return reply({ ok: false, reason: LONE_FILE });
		if (EDIT_REQUESTS.has(req.kind) && collabHost.readOnly) return reply({ ok: false, reason: viewing.current ? VIEWING : READ_ONLY });
		if (req.kind === 'open_file') return reply(openFilePayload(deps, a.path, a.line));
		if (req.kind === 'unsaved') return reply(unsavedPayload(deps));
		if (req.kind === 'diagnostics') return reply(diagnosticsPayload(deps));
		if (req.kind === 'problems') return reply(problemsPayload(a));
		if (req.kind === 'synctex') return reply(syncTexPayload(deps, a.line));
		if (req.kind === 'compile_config') return reply(compileConfigPayload(deps));
		if (req.kind === 'set_output_paths') return reply(setOutputPathsPayload(deps, a));
		if (req.kind === 'main_file') return void mainFilePayload(deps, a.path).then(reply);
		if (req.kind === 'comments') return void commentsPayload(deps.comments, a).then(reply);
		if (req.kind === 'comment_add') return void addCommentPayload(deps.comments, a).then(reply);
		if (req.kind === 'comment_reply') return void replyCommentPayload(deps.comments, a).then(reply);
		if (req.kind === 'comment_resolve') return void resolveCommentPayload(deps.comments, a).then(reply);
		if (req.kind === 'comment_reanchor') return void reanchorCommentPayload(deps.comments, a).then(reply);
		if (req.kind === 'suggest_edit') return void suggestEditPayload(deps.comments, a).then(reply);
		if (req.kind === 'suggestion_decide') return void decideSuggestionPayload(deps.comments, a).then(reply);
		if (req.kind === 'live_preview') return reply(livePreviewPayload(a.on));
		if (req.kind === 'compile') {
			const mode = compileLane();
			// the same gate startCompile holds, which only says so in a toast
			if (mode === 'terminal' && projectConfigSync.pending)
				return reply({
					ok: false,
					reason: "this folder's compile command waits for the user to accept it in the bar above the editor; nothing ran"
				});
			deps.runCompile();
			// dispatch only: a terminal compile publishes the parsed log BEFORE dropping busy, so the first
			// diagnostics reply with compiling:false already carries this run's results
			return reply({ ok: true, started: true, mode, note: COMPILE_NOTES[mode] });
		}
		if (req.kind === 'view_mode') return void viewModePayload(deps, a.mode).then(reply);
		if (req.kind === 'show_diff') {
			const rel = typeof a.path === 'string' ? a.path : null;
			if (rel) {
				const abs = resolveInWorkspace(rel);
				if (!abs) return reply({ ok: false, reason: 'path is outside this workspace' });
				if (!inOpenTree(abs)) return reply({ ok: false, reason: 'no such file in this workspace' });
				deps.openFile(abs);
				// the tab opens at once and its document later: diffing now compared the file open before
				return void loadedNow(deps, abs)
					.then((open) =>
						open ? viewModePayload(deps, 'diff') : { ok: false, reason: 'the file did not open', viewMode: deps.getViewMode() }
					)
					.then(reply);
			}
			return void viewModePayload(deps, 'diff').then(reply);
		}
		reply({ error: 'unknown request' });
	});

	return () => offRequest?.();
}
