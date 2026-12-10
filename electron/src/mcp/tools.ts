// The MCP tool surface: what the server tells a client at initialize, and every registered tool.
// The one change to a document is suggest_edit, which lands as a suggestion the reader decides on; the
// comment tools write the review log in .texpile only. See server.ts for the hosting story.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { snapshotWindows, type WorkspaceSnapshot } from './windowState';
import { askRenderer } from './bridge';
import { relayer } from './relay';
import { registerCommentTools } from './commentTools';
import { registerSuggestTools } from './suggestTools';
import { fail, ok } from './toolReply';
import { withEditModeLine } from './editModeLine';
import type { McpHost } from './server';

/**
 * Sent at initialize and injected into the client's context, so it is read once per session and
 * costs tokens every time - it holds only what changes what a caller DOES, not what Texpile is.
 * Everything here is something an agent gets wrong by default: writing over a buffer the user has
 * edited, quoting a line number at a window that is not showing lines, or treating a view change as
 * free when the user is sitting in front of it.
 */
const INSTRUCTIONS = [
	'Texpile is a local, offline editor for LaTeX, Typst and Markdown. It opens a FOLDER, and the file on disk IS the',
	'document: no database, no document ids, and saving writes the file back in place.',
	'',
	'What this server gives you is the state of the editor the user is actually looking at, and the ability to steer it.',
	'',
	'Texpile has three edit modes, and every tool reply ends with the current one. Editing: file edits apply as written.',
	'Suggesting: Texpile records every file edit as a suggestion the user accepts or rejects, in a shared session too, so',
	'edit with your own file tools. Viewing: Texpile does not block file edits, so edit no file unless the user confirms.',
	'suggest_edit puts one edit into the open file as a suggestion under your name, with a note, in Editing as well.',
	'decide_suggestion accepts or rejects a pending suggestion, when the user asks you to.',
	'',
	'Before you read a file from disk, check get_editor_state. A tab marked dirty means the editor holds newer content',
	'than the file, and get_unsaved returns it. Writing a file the editor holds unsaved edits in merges your change',
	'into them when it touches other words; only a change to the same words asks the user which to keep.',
	'',
	'.tex, .typ and .md files each open in Visual or Source view. Line numbers only mean anything in Source view. In',
	'Visual view the caret is a ProseMirror position that does not map to a line, and get_editor_state honestly reports',
	'null rather than guessing.',
	'',
	'The window belongs to the user. open_file, set_view_mode, show_diff and set_live_preview all change what is on',
	'their screen, so use them when you have something worth showing, not to mirror your own progress. A window can be',
	'split into editor groups; the tabs reported, and every file these tools open or edit, belong to the focused group.',
	'',
	"What compile does depends on get_editor_state.compileMode. terminal runs the project's command in a shell and",
	'ends, so poll get_diagnostics. live (LaTeX live mode) and typst-preview are engines that rebuild on every change',
	'with no run to wait for and no terminal: their diagnostics arrive by themselves. get_compile_config names the PDF',
	'the user is looking at in each mode.',
	'',
	'If a compile fails because the wrong file is main, or none is set, set_main_file fixes it and you can retry. A',
	'compile command that came with the folder runs only once the user accepts it; until then compile refuses.',
	'',
	'Do not infer where a build lands from the compile command. A folder can override the PDF and log paths',
	'independently of it, which is normal in a repo where one output directory serves several documents, so',
	'get_compile_config reports the resolved paths and set_output_paths is what changes them.',
	'',
	'No tool here sets the compile command. It belongs to the project, in .texpile/config.json, and Texpile hands it to',
	'a shell, so a command written there waits behind an accept bar until the user takes it. Write the file with your own',
	'file tools and say what you changed; set_output_paths retargets the build with no such step.',
	'',
	'Review comments and suggestions live in .texpile/comments.jsonl, pinned to the exact text they quote. Read them',
	'with get_annotations, never from that file. Rewriting a quoted sentence detaches its thread, and a detached thread',
	'reads as lost, not as done. So before editing a file, call get_annotations for it. When your edit addresses a thread, reply_to_comment with what changed, then resolve_comment.',
	'When it rewrites the quoted text but the thread should stay open, reanchor_comment it onto the new text; after',
	'renaming a file, reanchor its threads with the new path. Never write comments.jsonl yourself: the editor holds',
	'it in memory and its next append overwrites your line, and nothing written straight to disk reaches guests in',
	'a shared session. add_comment is for review notes of your own, not a replacement for a thread you could not',
	'reanchor - reply to and resolve that one, or leave it detached with a reply saying why. Pass your own name as',
	'by on every comment write; it is shown as the author. A thread get_annotations marks weak was found, but the words',
	'around it changed: check it is the sentence meant before acting on it.'
].join('\n');

export function buildServer(currentHost: () => McpHost | null): McpServer {
	const server = new McpServer({ name: 'texpile', version: '1' }, { capabilities: { tools: {} }, instructions: INSTRUCTIONS });
	withEditModeLine(server, (root) => currentHost()?.windowFor(root) ?? null);

	server.registerTool(
		'get_editor_state',
		{
			title: 'Get Texpile editor state',
			description:
				'What Texpile is showing right now: every open workspace window, its tabs and which have ' +
				'unsaved changes, the active file, view mode, caret and selection. Use this to work on what ' +
				'the user is actually looking at. Prefer the workspace whose root matches your working ' +
				'directory over the focused one, since focus changes when the user clicks another window. ' +
				"The tabs are the focused editor group's. compileMode says what compile does: terminal runs the " +
				'project command; live is LaTeX live mode, an engine that rebuilds on each change into ' +
				'_draft/draft.pdf; typst-preview renders the Typst main in the Preview pane and writes no PDF; ' +
				'remote compiles an online project where it is hosted. ' +
				'In the last two, diagnostics come from that engine as it goes. editMode is editing, suggesting or ' +
				'viewing; viewing refuses comment and suggestion writes. fileEditsTracked says a file edit lands as a suggestion.',
			inputSchema: {}
		},
		async () => {
			const h = currentHost();
			if (!h) return fail('server not running');
			const workspaces: WorkspaceSnapshot[] = snapshotWindows(h.windowObjects(), (id) => h.rootFor(id));
			const focused = workspaces.find((w) => w.focused)?.root ?? null;
			return {
				content: [{ type: 'text' as const, text: JSON.stringify({ focused, workspaces }, null, 2) }]
			};
		}
	);

	/** every tool below needs a window; root picks one when several are open */
	function target(root?: string) {
		return currentHost()?.windowFor(root) ?? null;
	}
	const relay = relayer(target);

	server.registerTool(
		'get_unsaved',
		{
			title: 'Get unsaved editor content',
			description:
				'The in-editor text of the active file when it has unsaved changes, and in others every other ' +
				'file with unsaved changes. Call this whenever get_editor_state reports a dirty tab: the copy ' +
				'on disk is stale, so reading the file would give you older content than the user is looking ' +
				'at. Returns dirty:false and no content when the active file is saved, in which case read it ' +
				'from disk as normal.',
			inputSchema: { root: z.string().optional().describe('workspace root; defaults to the focused window') }
		},
		async ({ root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			// pulled rather than pushed: a dirty 2 MB paper is not worth sending on every keystroke
			const data = await askRenderer(t.win, 'unsaved');
			if (data === null) return fail('the editor did not respond in time (it may be busy loading a large document)');
			return ok(data);
		}
	);

	server.registerTool(
		'get_diagnostics',
		{
			title: 'Get compile errors and warnings',
			description:
				'Errors and warnings parsed from a compile, with file and line. It compiles nothing itself, ' +
				'so ALWAYS check which run you are being handed: compiling:true means a compile is in ' +
				'flight and everything here predates it, and logWrittenAt says when the .log this came from ' +
				'was written. endSignal says how the end of a run is detected: shell-exit is trustworthy, ' +
				'while log-quiet is inferred from the log going still and can flip compiling to false ' +
				'during a long between-pass pause - if you see log-quiet, confirm logWrittenAt has stopped ' +
				'moving across two polls a few seconds apart before treating the numbers as final. ' +
				'Reading straight after calling compile, without checking those, gets you the ' +
				'PREVIOUS run - errors rarely differ between two runs so it looks right, while status.pages ' +
				'quietly describes the document you had before. mode says where these came from: in live ' +
				'and typst-preview mode the engine publishes after each pass of its own, compiling stays false ' +
				'and there is nothing to poll for.',
			inputSchema: { root: z.string().optional().describe('workspace root; defaults to the focused window') }
		},
		async ({ root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const data = await askRenderer(t.win, 'diagnostics');
			if (data === null) return fail('the editor did not respond in time');
			return ok(data);
		}
	);

	server.registerTool(
		'get_problems',
		{
			title: 'Get the Problems tab',
			description:
				'The rows of the Problems tab, with every filter on and ignored rows left out: compile errors and ' +
				"warnings, the open file's checks, spelling and grammar, and, when a main file is set, reference, " +
				"style and spelling checks across the main document's files. kind is error, warning, spelling, " +
				'grammar, style, reference or box. line is 1-based, words is the text a row is about, and fix names ' +
				'the change the Fix button makes. Spelling of files other than the open one is listed only when a main ' +
				'file is set. Rows past 200 are cut; total says how many matched.',
			inputSchema: {
				root: z.string().optional().describe('workspace root; defaults to the focused window'),
				file: z.string().optional().describe('only rows in this workspace-relative file'),
				kind: z.enum(['error', 'warning', 'spelling', 'grammar', 'style', 'reference', 'box']).optional().describe('only rows of this kind')
			}
		},
		async ({ root, file, kind }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const data = await askRenderer(t.win, 'problems', { file, kind });
			if (data === null) return fail('the editor did not respond in time');
			return ok(data);
		}
	);

	server.registerTool(
		'open_file',
		{
			title: 'Open a file in Texpile',
			description:
				'Bring a file in the workspace forward in the editor, optionally at a line. NOTE: passing a ' +
				'line switches the window to Source mode, because a line number only means anything there - ' +
				'omit it to open the file without changing how the user is viewing their document. Paths are ' +
				'workspace-relative, and the file opens in the focused editor group.',
			inputSchema: {
				path: z.string().describe('workspace-relative path, e.g. sections/method.tex'),
				line: z.number().int().positive().optional().describe('1-based line; switches to Source mode'),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		// resolved against the open tree, never the filesystem: a path this workspace does not hold is refused
		({ path: p, line, root }) => relay(root, 'open_file', { path: p, line })
	);

	server.registerTool(
		'show_diff',
		{
			title: 'Show a file diff in Texpile',
			description:
				"Open a comparison tab of the file's working changes against git HEAD, beside the file. Useful " +
				'after you have edited files, so the user can see what changed. This changes what is on ' +
				'screen, so use it when you have something worth showing, not speculatively.',
			inputSchema: {
				path: z.string().optional().describe('workspace-relative path; defaults to the active file'),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ path: p, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			// a request, not a command: entering diff is refused outright when the folder is not a git
			// repo, and reporting success we never confirmed is how a caller gets misled
			const r = (await askRenderer(t.win, 'show_diff', { path: p })) as { ok?: boolean; reason?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'the editor refused to show a diff');
			return ok(r);
		}
	);

	server.registerTool(
		'set_view_mode',
		{
			title: 'Set the Texpile view mode',
			description:
				'Switch the open .tex, .typ or .md file between Visual (WYSIWYG) and Source. diff is the same as ' +
				'show_diff: it opens a comparison tab and leaves the mode alone. Changes what the user sees, so ' +
				'prefer leaving it alone unless the mode is the point - for example switching to Source ' +
				'before pointing at a specific line.',
			inputSchema: {
				mode: z.enum(['visual', 'source', 'diff']),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ mode, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const r = (await askRenderer(t.win, 'view_mode', { mode })) as { ok?: boolean; reason?: string; viewMode?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(`${r.reason ?? 'refused'} (still in ${r.viewMode ?? 'unknown'} mode)`);
			return ok(r);
		}
	);

	server.registerTool(
		'synctex_to_line',
		{
			title: 'Show a source line in the PDF',
			description:
				'Forward sync: scroll the output pane to where a line of the open file renders, and open the ' +
				'pane if it is closed. This is the good way to point at something, because the user keeps ' +
				'reading their document while seeing the typeset result. LaTeX files need a compiled PDF with ' +
				'SyncTeX data (approximate if the file changed since the last compile), which in live mode is ' +
				"the live engine's; Typst files jump the Preview pane instead, which must be running - Typst " +
				'has no SyncTeX. Markdown has no output pane.',
			inputSchema: {
				line: z.number().int().positive().describe('1-based line in the currently open file'),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ line, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const r = (await askRenderer(t.win, 'synctex', { line })) as { ok?: boolean; reason?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'could not sync to that line');
			return ok(r);
		}
	);

	server.registerTool(
		'set_main_file',
		{
			title: 'Set the project main file',
			description:
				'Point the project at the file that gets compiled: the .tex with \\documentclass and ' +
				'\\begin{document}, or the entry .typ of a Typst project. This is also the root of the macro ' +
				'scan, so it decides which command definitions the editor knows about across the project. With ' +
				'the compile format on Auto, the extension also picks the typesetter: a .typ main compiles with ' +
				'Typst, a .tex main with the LaTeX command (get_compile_config reports the format in effect). ' +
				'get_editor_state reports the current main. Omit path to clear it. Setting the file that is ' +
				'already main is a no-op, not a toggle. Reach for this when compile fails because the wrong ' +
				'file is main, or none is set.',
			inputSchema: {
				path: z.string().optional().describe('workspace-relative .tex or .typ path; omit to clear'),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ path: p, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			// a request, not a command: a path outside the workspace or one that is not a .tex/.typ is
			// refused, and a caller told it succeeded would compile the wrong thing and never learn why
			const r = (await askRenderer(t.win, 'main_file', { path: p })) as { ok?: boolean; reason?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'the editor refused to set the main file');
			return ok(r);
		}
	);

	server.registerTool(
		'compile',
		{
			title: 'Compile the document',
			description:
				'Compile, exactly as the toolbar button does; the reply says which mode ran and what to do next. ' +
				'terminal: returns as soon as the command starts, so the reply is NOT a result. Poll ' +
				'get_diagnostics until compiling is false; that same reply then already contains the results ' +
				'of this run (diagnostics are published before the run is marked finished, even when latexmk ' +
				'found the build up to date). It runs in its own terminal, never the shell the user is in. ' +
				'live: asks the live engine for a full pass; no terminal. typst-preview: opens the Preview ' +
				'pane, which renders on every change. Refused while a compile command that came with the ' +
				'folder waits for the user to accept it.',
			// No engine and no flags, deliberately. The compile runs with -no-shell-escape, which is the
			// only thing standing between "compile a .tex file" and arbitrary code execution; a flags
			// passthrough would hand that to anything able to write a .tex file, including the caller.
			inputSchema: { root: z.string().optional().describe('workspace root; defaults to the focused window') }
		},
		async ({ root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const r = (await askRenderer(t.win, 'compile')) as { ok?: boolean; reason?: string; mode?: string; note?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'the editor did not compile');
			// pass the renderer's own mode and guidance through rather than restating it here, so the
			// two cannot drift apart
			return ok(r);
		}
	);

	server.registerTool(
		'get_compile_config',
		{
			title: 'Get the compile configuration',
			description:
				'The compile command, its format (latex or typst), mode (terminal, live or typst-preview), the ' +
				'engine, the output directory, and - the part worth having - the RESOLVED paths the PDF pane and ' +
				'the log parser actually watch. In a monorepo those are routinely not what the command implies, ' +
				"because a folder can override either one. In live mode pdfPath is the live engine's " +
				'_draft/draft.pdf and logPath is null; in typst-preview mode both are null. Read this before ' +
				'assuming where a build landed.',
			inputSchema: { root: z.string().optional().describe('workspace root; defaults to the focused window') }
		},
		async ({ root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const data = await askRenderer(t.win, 'compile_config');
			if (data === null) return fail('the editor did not respond in time');
			return ok(data);
		}
	);

	server.registerTool(
		'set_output_paths',
		{
			title: 'Retarget the build output',
			description:
				'Point the build somewhere else: outputDir changes where the engine writes (the ' +
				'-output-directory flag is substituted into the existing command, leaving its other flags ' +
				'alone), while pdf and log override where the viewer READS, for when the command writes ' +
				'somewhere the editor cannot infer. pdf/log are literal file paths - no {main} - and pass an ' +
				'empty string to clear one. Returns the new resolved configuration.',
			inputSchema: {
				// a directory only, and a restricted one: this value is spliced into a shell command line,
				// so the renderer refuses quotes and metacharacters outright
				outputDir: z.string().optional().describe('directory the engine writes to, e.g. build/paper'),
				pdf: z.string().optional().describe('literal path to the compiled .pdf; empty string clears the override'),
				log: z.string().optional().describe('literal path to the .log; empty string clears the override'),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ outputDir, pdf, log, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const r = (await askRenderer(t.win, 'set_output_paths', { outputDir, pdf, log })) as { ok?: boolean; reason?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'the editor refused the change');
			return ok(r);
		}
	);

	server.registerTool(
		'set_live_preview',
		{
			title: 'Turn the live preview on or off',
			description:
				'For a LaTeX main file this is live mode: an engine that rebuilds into _draft/draft.pdf on each ' +
				'change instead of running the compile command. For a Typst main it is the Preview pane. Saved ' +
				"in the folder's .texpile/config.json, the same switch as the compile settings. Live mode cannot " +
				'be turned on while the window hosts a shared session.',
			inputSchema: {
				on: z.boolean(),
				root: z.string().optional().describe('workspace root; defaults to the focused window')
			}
		},
		async ({ on, root }) => {
			const t = target(root);
			if (!t) return fail('no matching Texpile window');
			const r = (await askRenderer(t.win, 'live_preview', { on })) as { ok?: boolean; reason?: string } | null;
			if (r === null) return fail('the editor did not respond in time');
			if (!r.ok) return fail(r.reason ?? 'the editor refused the change');
			return ok(r);
		}
	);

	registerCommentTools(server, target);
	registerSuggestTools(server, target);

	return server;
}
