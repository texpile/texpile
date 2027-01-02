// settings.json and its IPC surface.
//
// v1: settings.json holds only machine/app configuration - what MAIN reads before a window
// exists, plus deliberate user preferences. Layout memory, personal data and per-folder state
// live in the renderer's versioned localStorage blobs; the compile surface lives in each
// folder's .texpile/config.json. The renderer migrates pre-restructure files on first load
// (see src/lib/migration) and replaces this file whole via settings:replace.
import { app, ipcMain } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setToolDirs } from './shell/toolDirs';
import { upgradeAgentSettings } from './ai/agentSettingsUpgrade';
import { DEFAULT_AGENT_MODELS } from './ai/agentChoice';

export const DEFAULT_SETTINGS = {
	v: 1,
	reopenLastFolder: true,
	spellcheck: false,
	englishVariant: '', // the English spelling and grammar follow: 'american', 'british', ...; '' = the system's own
	spellLanguage: 'en', // spelling's language for a document that names none: 'en', 'de', 'pt-BR', ...
	grammarRules: {} as Record<string, boolean>, // grammar rules turned on or off by hand, over the defaults
	latexChecks: {} as Record<string, boolean>, // LaTeX checks turned on or off by id; a check not listed is on
	completionByMode: true, // completion offers math commands in equations and text commands in text
	argumentHints: true, // a command shows the arguments it takes as you type
	checkForUpdates: true,
	uiZoom: 1, // whole-window zoom factor (webContents.setZoomFactor); the View menu adjusts it
	scratchPad: true, // the Scratch pad section under Contents
	mathPreview: true, // live math preview tooltip in source mode
	globalSnippets: true, // load the snippets.json in the data folder
	autoFraction: false, // in source math, a/ becomes \frac{a}{}
	tabOut: false, // in source math, Tab moves past the next closing bracket, then out of the formula
	matrixKeys: false, // in source matrices, Tab adds a column and Shift+Enter a row
	sourceLineWrap: true, // soft-wrap long lines in Source mode
	visualJustify: true, // paragraphs in the visual editor fill the column edge to edge
	visualHyphenate: false, // long words may split at line ends in justified text
	// the Font Configurator's; what each one means is in the renderer's fonts/fontSettings.ts
	appFont: '',
	textFont: '',
	headingFont: '',
	textWeight: 400,
	textSize: 0,
	textLineHeight: 0,
	textSpacing: 0,
	sourceFont: '',
	sourceWeight: 400,
	sourceLigatures: true,
	sourceSize: 14,
	sourceLineHeight: 1.6,
	sourceSpacing: 0,
	terminalFont: '',
	terminalWeight: 400,
	terminalSize: 13,
	terminalLineHeight: 1,
	terminalSpacing: 0,
	smartPaste: true, // formatting, tables and Markdown from other apps come in converted on paste
	typstPreviewFollow: false,
	latexindentArgs: '', // added before the file when Format Document runs latexindent
	tinymistSettings: '', // a JSON object of tinymist server settings
	editorKeymap: 'default', // modal keybindings for the source editor: 'default' | 'vim' | 'emacs'
	foldOnOpen: 'off', // what the source editor folds when a file first opens: 'off' | 'floats' | 'equations' | 'environments' | 'everything'
	uiLocale: 'en', // UI display language, not the LaTeX document language. Overridden per-read by
	// the detected system language until the user picks one; see systemUiLocale + readSettings.
	collabRelayUrl: 'wss://collab.texpile.com', // shared-session relay endpoint
	cloudServerUrl: 'wss://projects.texpile.com', // the shared projects server a cloud link joins
	// Let an MCP client (Claude Code, Claude Desktop) see what the editor is showing. Off by
	// default: connecting also requires pasting a config snippet into the client, so defaulting this
	// on would open a loopback port for everyone while buying nothing until they act anyway.
	mcpEnabled: false,
	// 0 = use the channel default (mcp.PORT_DEFAULT / PORT_DEFAULT_DEV). Fixed rather than
	// ephemeral so a client config keeps working across restarts; overridable for a port clash.
	mcpPort: 0,
	aiOff: false, // Preferences › AI agent's "Use AI features" switched off: no agent runs and no AI feature shows
	// the one agent every AI feature uses: a preset or 'custom'; '' = none picked yet. Here, not in a project's config,
	// so a project can never pick the program that runs
	agent: '',
	agentCommand: '', // the 'custom' agent's command line; it speaks ACP on stdin and stdout
	// each agent's model per task (ai/agentChoice.ts ModelTask), from the list it gives; '' or missing = its own default
	agentModels: DEFAULT_AGENT_MODELS,
	// Harper's findings checked and added to by the agent: the paragraphs on screen
	proofreadAi: true,
	proofreadAddTerms: true, // names and field terms the model recognizes go into the dictionary
	mathFromWords: true, // a phrase typed in the math search goes to the agent
	openFolders: [] as string[], // folders open across windows; maintained here for session restore
	windowBounds: null as null | { x: number; y: number; width: number; height: number; maximized: boolean }, // the last window closed
	toolDirs: [] as string[], // searched before PATH by every program Texpile starts; see shell/toolDirs.ts
	checkForNewVersions: true, // fetch co-authors' versions every few minutes while focused (renderer scmAutoCheck)
	localHistory: true // keep a copy of each file as it is saved (localHistory.ts); the renderer asks before each save
};

// The UI languages we ship. Anything else, or a failed probe, falls back to English.
type UiLocale = 'en' | 'de' | 'zh-Hans' | 'zh-Hant' | 'pt-BR' | 'es' | 'fr';
let cachedLocale: UiLocale | null = null;
/** first-run UI language from the OS. A stored uiLocale always wins (readSettings' merge order),
 *  so a deliberate choice is never overridden on a later launch. */
function systemUiLocale(): UiLocale {
	if (cachedLocale) return cachedLocale;
	let tags: string[] = [];
	try {
		// preferred-languages is in OS preference order; getLocale is the single-value fallback
		tags = app.getPreferredSystemLanguages?.() ?? [];
		if (!tags.length) tags = [app.getLocale()];
	} catch {
		/* both throw before app-ready on some platforms; stay unset and retry on the next read */
	}
	if (!tags.length) return 'en'; // uncached: this was a failed probe, not a real answer
	for (const raw of tags) {
		const tag = raw.toLowerCase();
		if (tag.startsWith('de')) return (cachedLocale = 'de');
		if (tag.startsWith('es')) return (cachedLocale = 'es');
		if (tag.startsWith('fr')) return (cachedLocale = 'fr');
		// the only Portuguese we ship, so pt-PT lands here rather than in English
		if (tag.startsWith('pt')) return (cachedLocale = 'pt-BR');
		// an explicit script subtag wins over region: zh-Hans-HK is Simplified despite the HK region.
		// Only when no script is present do TW/HK/MO imply Traditional; everything else is Simplified.
		if (tag.startsWith('zh')) {
			const hant = /hant/.test(tag) || (!/hans/.test(tag) && /-(tw|hk|mo)\b/.test(tag));
			return (cachedLocale = hant ? 'zh-Hant' : 'zh-Hans');
		}
		if (tag.startsWith('en')) return (cachedLocale = 'en');
		// unsupported language: keep looking, the user's next preference may be one we ship
	}
	return (cachedLocale = 'en');
}

function settingsFile(): string {
	return path.join(app.getPath('userData'), 'settings.json');
}

// settings nothing reads any more: left out of what is read, so the next write drops them from the file
const RETIRED_SETTINGS = ['setupSeen'];

function storedSettings(): Record<string, unknown> {
	try {
		// tolerate a UTF-8 BOM (an externally-edited file): JSON.parse rejects it, and the silent
		// catch below would then reset EVERY setting to defaults
		const stored = JSON.parse(fs.readFileSync(settingsFile(), 'utf8').replace(/^\uFEFF/, '')) as Record<string, unknown>;
		for (const k of RETIRED_SETTINGS) delete stored[k];
		return upgradeAgentSettings(stored);
	} catch {
		return {}; // no file yet (genuine first run) or unreadable: fall back to defaults + detection
	}
}

export function readSettings(): Record<string, unknown> {
	// detected system language fills in only until a stored/chosen uiLocale wins (spread order)
	return { ...DEFAULT_SETTINGS, uiLocale: systemUiLocale(), ...storedSettings() };
}

export function writeSettings(partial: Record<string, unknown> | undefined): Record<string, unknown> {
	const stored = storedSettings();
	const next: Record<string, unknown> = { ...DEFAULT_SETTINGS, ...stored, ...(partial || {}) };
	// never freeze the auto-detected language into the file: only a previously stored value or a
	// deliberate change (uiLocale in `partial`, from Preferences) persists, so an incidental write
	// like remembering open folders won't stop the app from following the OS language.
	if (!('uiLocale' in stored) && !(partial && 'uiLocale' in partial)) delete next.uiLocale;
	try {
		fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2));
	} catch (e) {
		console.error('Failed to write settings:', e);
	}
	// hand back the effective settings (with detection applied) so callers see a complete object
	return { ...DEFAULT_SETTINGS, uiLocale: systemUiLocale(), ...next };
}

/** write exactly what was given, no merge: the migration's deletions must stick. An object that
 *  carries no uiLocale stays without one, so OS-language detection keeps working (writeSettings'
 *  rule, preserved here by NOT spreading defaults in). */
function replaceSettings(full: Record<string, unknown>): void {
	try {
		fs.writeFileSync(settingsFile(), JSON.stringify(full, null, 2));
	} catch (e) {
		console.error('Failed to replace settings:', e);
	}
}

export function registerSettingsIpc(): void {
	ipcMain.handle('settings:get', () => readSettings());
	ipcMain.handle('settings:set', (_e, partial: Record<string, unknown>) => {
		const next = writeSettings(partial);
		if (partial && 'toolDirs' in partial) setToolDirs(next.toolDirs);
		return next;
	});
	// replace the file WHOLE - the migration's write. Merge-writes cannot delete keys, and deleting
	// keys is most of what a migration does.
	ipcMain.handle('settings:replace', (_e, full: Record<string, unknown>) => {
		if (typeof full !== 'object' || full === null || Array.isArray(full)) return;
		replaceSettings(full);
		setToolDirs(full.toolDirs);
	});
}
