// Persisted app settings: userData/settings.json via the native bridge in Electron, localStorage
// in browser dev. New settings also go in the main process DEFAULT_SETTINGS so on-disk defaults
// match.
//
// v1 holds ONLY what earns a place in a machine-global, human-readable file the MAIN process can
// read before a window exists: session restore, locale, MCP, update checks, and deliberate user
// preferences. Everything else moved in the storage restructure - layout memory to
// texpile:layout, personal data to texpile:users, per-folder state to texpile:workspaces, and the
// whole compile surface (command, outputs, toggles) to each folder's .texpile/config.json.
import { browser } from '$lib/runtime';
import { box } from '$lib/runes/box.svelte';
import { setLocale as setParaglideLocale } from '$lib/paraglide/runtime';
import { migrateSettingsObject } from '$lib/migration/settings';
import type { EnglishVariant } from '$lib/editor/spellcheck/config/grammarRules';
import type { SpellLanguage } from '$lib/editor/spellcheck/languages/spellLanguages';
import { FONT_DEFAULTS, type FontSettings } from '$lib/fonts/fontSettings';
import type { AiAgent, ModelTask } from '$lib/ai/agent/aiAgents';

export type AppSettings = FontSettings & {
	/** settings.json's own shape version; absent means pre-restructure and triggers migration */
	v: 1;
	reopenLastFolder: boolean;
	/** Harper spell-check enabled. */
	spellcheck: boolean;
	/** the English that spelling and grammar follow; '' = the system's own */
	englishVariant: '' | EnglishVariant;
	/** the language spelling is checked in when a document names none and its folder chose none */
	spellLanguage: SpellLanguage;
	/** grammar rules the user turned on or off; a rule not here follows its default (grammarRules.ts) */
	grammarRules: Record<string, boolean>;
	/** LaTeX checks turned on or off, by check id; a check not here is on (latexChecks.ts) */
	latexChecks: Record<string, boolean>;
	/** completion offers what fits the mode: math commands in equations, text commands in text */
	completionByMode: boolean;
	/** a command shows the arguments it takes as you type */
	argumentHints: boolean;
	/** check the update feed (updates.texpile.com) for a newer version on launch; downloads stay click-only. */
	checkForUpdates: boolean;
	/** let an MCP client (Claude Code, Claude Desktop) read what the editor is showing. Off by
	 * default: connecting also needs a config snippet pasted into the client, so defaulting this on
	 * would open a loopback port for everyone while buying nothing until they act anyway. */
	mcpEnabled: boolean;
	/**
	 * Let a connected MCP client REWRITE the compile command outright.
	 *
	 * Separate from mcpEnabled, and off even when that is on, because it is a different kind of
	 * permission: the compile command is a shell command line, so a client that can set it can run
	 * anything this user can. Everything else the server exposes reads state or moves the window.
	 *
	 * Retargeting the OUTPUT DIRECTORY does not need this - that path goes through
	 * sanitizeOutputDir and can only ever change where the build lands.
	 */
	/** whole-window zoom factor (1 = 100%), applied via webContents.setZoomFactor. */
	uiZoom: number;
	/** auto follows the system's reduced motion */
	reduceMotion: 'auto' | 'on' | 'off';
	/** the Scratch pad section under Contents */
	scratchPad: boolean;
	/** newest changelog version the What's New modal was dismissed for. */
	whatsNewSeen: string;
	/** live math preview tooltip in source mode. */
	mathPreview: boolean;
	/** load the snippets.json in Texpile's data folder */
	globalSnippets: boolean;
	/** in source math, `a/` becomes \frac{a}{} (LaTeX and Markdown) */
	autoFraction: boolean;
	/** in source math, Tab moves past the next closing bracket, then out of the formula */
	tabOut: boolean;
	/** in source matrices and aligned equations, Tab adds a column and Shift+Enter a row */
	matrixKeys: boolean;
	/** in visual math, (, [ and { add their closing bracket */
	mathCloseBrackets: boolean;
	/** in visual math, | adds a second | (only while brackets close) */
	mathCloseBars: boolean;
	/** in visual math, a digit typed into an empty superscript leaves it */
	mathSuperscriptExit: boolean;
	/** the floating Comment button offered over a selection, in BOTH editors. */
	commentPill: boolean;
	/** soft-wrap long lines in Source mode instead of scrolling horizontally. */
	sourceLineWrap: boolean;
	/** paragraphs in the visual editor fill the column edge to edge, with words split where that helps. */
	visualJustify: boolean;
	/** long words may split at line ends in justified text. The hyphens are drawn, never written to the file. */
	visualHyphenate: boolean;
	/** the widest the visual editor's text column grows */
	visualWidth: 'narrow' | 'medium' | 'wide' | 'full';
	/** formatting, tables and Markdown from other apps are converted on paste; off pastes their plain text */
	smartPaste: boolean;
	/** the Typst preview scrolls to follow the caret. Off by default, as in tinymist. A pane
	 *  behavior about YOUR caret, which is why it stays here and not in the project's config. */
	typstPreviewFollow: boolean;
	/** words added before the file when Format Document runs latexindent. Main reads it, see electron/src/fs/formatLatex.ts */
	latexindentArgs: string;
	/** a JSON object of tinymist server settings, laid over Texpile's own */
	tinymistSettings: string;
	/** the Zotero citation picker (Insert menu, palette, topbar). On by default: it only probes
	 *  Zotero when invoked, so leaving it available costs nothing until it is used. */
	zoteroEnabled: boolean;
	/** Cite by DOI or arXiv ID (context menus, palette). On by default: nothing leaves the machine
	 *  until someone looks an ID up, and then only that ID, to doi.org. */
	citeByDoiEnabled: boolean;
	/** Open Overleaf Project on the start screen */
	overleafEnabled: boolean;
	/** Cloud projects on the start screen; a link someone sends opens either way */
	cloudEnabled: boolean;
	/** Convert To through the writer's own pandoc */
	pandocEnabled: boolean;
	/** modal keybindings for the source editor and code blocks. */
	editorKeymap: 'default' | 'vim' | 'emacs';
	/** what the source editor folds the first time a file opens, from nothing to every fold */
	foldOnOpen: 'off' | 'floats' | 'equations' | 'environments' | 'everything';
	/** UI display language. Not the LaTeX document language (see DocumentLanguage). */
	uiLocale: 'en' | 'zh-Hans' | 'zh-Hant' | 'de' | 'pt-BR' | 'es' | 'fr';
	/** shared-session relay endpoint (ws:// or wss://); the self-hosted-relay escape hatch. */
	collabRelayUrl: string;
	/** the shared projects server a cloud link joins; a hand-edit for a local server */
	cloudServerUrl: string;
	/** folders open across windows; maintained by the MAIN process for session restore.
	 *  read-only here: renderers never write it. */
	openFolders: string[];
	/** MCP port override (0 = channel default); a hand-edit escape hatch for port clashes. */
	mcpPort: number;
	/** Preferences › AI agent's "Use AI features" switched off: every AI feature hidden, no agent started, the MCP server stopped */
	aiOff: boolean;
	/** the one agent every AI feature uses; '' until one is picked. Main reads it, see electron/src/ai */
	agent: AiAgent | '';
	/** the custom agent's command line; it speaks ACP on its input and output */
	agentCommand: string;
	/** each agent's model per task, one of the ids it lists; missing or '' = its own default */
	agentModels: Record<string, Partial<Record<ModelTask, string>>>;
	/** Harper's findings on the paragraphs on screen checked and added to by the agent. Main reads it, see electron/src/ipc/proofreadIpc.ts */
	proofreadAi: boolean;
	/** names, abbreviations and field terms the model recognizes go into the dictionary */
	proofreadAddTerms: boolean;
	/** a phrase typed in the math search goes to the agent */
	mathFromWords: boolean;
	/** folders searched before PATH; per machine, so never in a project's config */
	toolDirs: string[];
	/** look for co-authors' new versions every few minutes while the window is in front (VS Code's
	 *  git.autofetch, on by default here: a writer's conflicts come from editing before a Sync) */
	checkForNewVersions: boolean;
	/** Local History: a copy of each file as it is saved, kept in the app's data. On by default: it
	 *  is the only way back to text written since the last version, and costs nothing until needed. */
	localHistory: boolean;
};

/** default compile command. -cd runs the compile in the main file's own directory, so a main file in
 *  a subfolder resolves its \input siblings (TeX resolves those against the working directory, and
 *  the terminal's is the workspace root); it is a no-op when the main file is at the root.
 *  -interaction=nonstopmode keeps errors from parking the engine at its interactive prompt;
 *  -synctex=1 enables source<->PDF sync; -file-line-error gives file:line attribution. */
export const DEFAULT_COMPILE_COMMAND =
	'latexmk -cd -lualatex -interaction=nonstopmode -file-line-error -synctex=1 -output-directory=output {main}';

/** the hosted blind relay; users can point at their own, and the share/join dialogs reset to this */
export const DEFAULT_COLLAB_RELAY_URL = 'wss://collab.texpile.com';
export const DEFAULT_CLOUD_SERVER_URL = 'wss://projects.texpile.com';

const DEFAULTS: AppSettings = {
	...FONT_DEFAULTS,
	v: 1,
	reopenLastFolder: true,
	spellcheck: false,
	englishVariant: '',
	spellLanguage: 'en',
	grammarRules: {},
	latexChecks: {},
	completionByMode: true,
	argumentHints: true,
	checkForUpdates: true,
	mcpEnabled: false,
	uiZoom: 1,
	reduceMotion: 'auto',
	scratchPad: true,
	whatsNewSeen: '',
	mathPreview: true,
	globalSnippets: true,
	autoFraction: false,
	tabOut: false,
	matrixKeys: false,
	mathCloseBrackets: true,
	mathCloseBars: false,
	mathSuperscriptExit: false,
	commentPill: true,
	sourceLineWrap: true,
	visualJustify: true,
	visualHyphenate: false,
	visualWidth: 'medium',
	smartPaste: true,
	typstPreviewFollow: false,
	latexindentArgs: '',
	tinymistSettings: '',
	zoteroEnabled: true,
	citeByDoiEnabled: true,
	overleafEnabled: true,
	cloudEnabled: true,
	pandocEnabled: true,
	editorKeymap: 'default',
	foldOnOpen: 'off',
	uiLocale: 'en',
	collabRelayUrl: DEFAULT_COLLAB_RELAY_URL,
	cloudServerUrl: DEFAULT_CLOUD_SERVER_URL,
	openFolders: [],
	mcpPort: 0,
	aiOff: false,
	agent: '',
	agentCommand: '',
	// Claude Code's models by alias, which follow its newest of each; as main has them in electron/src/ai/agentChoice.ts
	agentModels: { claude: { proofread: 'haiku', refine: 'sonnet', convert: 'opus' } },
	proofreadAi: true,
	proofreadAddTerms: true,
	mathFromWords: true,
	toolDirs: [],
	checkForNewVersions: true,
	localHistory: true
};

const LS_KEY = 'texpile:settings';

type NativeSettings = {
	/** the settings main already had when it made this window; saves a round trip before mount */
	bootstrap?: { settings?: Record<string, unknown> };
	getSettings?: () => Promise<Partial<AppSettings>>;
	setSettings?: (partial: Partial<AppSettings>) => Promise<AppSettings>;
	replaceSettings?: (full: Record<string, unknown>) => Promise<void>;
};
function nativeBridge(): NativeSettings | undefined {
	if (!browser) return undefined;
	return (window as unknown as { texpileNative?: NativeSettings }).texpileNative;
}

/** reactive global settings; defaults until loadSettings() hydrates it. */
export const settings = box<AppSettings>({ ...DEFAULTS });

// memoize the load promise, not a boolean: every caller awaits the same hydration.
// a flag flipped before the await let early callers read stale defaults.
let loadPromise: Promise<AppSettings> | null = null;

/** hydrates settings from disk (Electron) or localStorage. idempotent. */
export function loadSettings(): Promise<AppSettings> {
	if (loadPromise) return loadPromise;
	loadPromise = (async () => {
		let raw: Record<string, unknown> = {};
		const n = nativeBridge();
		const snapshot = n?.bootstrap?.settings;
		if (snapshot && Object.keys(snapshot).length) {
			raw = snapshot;
		} else if (n?.getSettings) {
			try {
				raw = (await n.getSettings()) as Record<string, unknown>;
			} catch {
				/* fall back to defaults */
			}
		} else if (browser) {
			try {
				raw = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
			} catch {
				/* ignore malformed json */
			}
		}
		// pre-restructure settings migrate here, in the ONE place settings hydrate: the slimmed
		// object replaces the file whole (merge-writes cannot delete keys), and this run continues
		// on the migrated shape.
		const migrated = migrateSettingsObject(raw);
		if (migrated) {
			raw = migrated;
			if (n?.replaceSettings) n.replaceSettings(migrated).catch(() => {});
			else if (browser) {
				try {
					localStorage.setItem(LS_KEY, JSON.stringify(migrated));
				} catch {
					/* ignore */
				}
			}
		}
		const merged = { ...DEFAULTS, ...(raw as Partial<AppSettings>), v: 1 as const };
		settings.current = merged;
		// reload:false: this runs before main.ts mounts the app, so nothing has rendered
		// the base locale yet and there's nothing to correct with a reload.
		applyUiLocale(merged.uiLocale, { reload: false });
		return merged;
	})();
	return loadPromise;
}

/** syncs Paraglide's runtime locale and <html lang> to match a uiLocale value. reload defaults
 *  to true (Paraglide's default): none of the app's message() calls are reactive in place, so
 *  a locale switch after the app has already rendered needs a full reload to take effect. */
export function applyUiLocale(locale: AppSettings['uiLocale'], opts?: { reload?: boolean }): void {
	if (typeof document !== 'undefined') document.documentElement.lang = locale;
	setParaglideLocale(locale, opts);
}

/** back-compat alias used by the start screen. */
export async function getSettings(): Promise<AppSettings> {
	return loadSettings();
}

// send ONLY the changed fields: the main process merges them into settings.json, so two
// windows writing different settings can't clobber each other's fields with stale copies
function persist(patch: Partial<AppSettings>): void {
	const n = nativeBridge();
	if (n?.setSettings) {
		n.setSettings(patch).catch(() => {});
		return;
	}
	if (browser) {
		try {
			localStorage.setItem(LS_KEY, JSON.stringify(settings.current));
		} catch {
			/* ignore */
		}
	}
}

/** merges a partial update into the global settings and persists it immediately. */
export function updateSettings(partial: Partial<AppSettings>): void {
	settings.current = { ...settings.current, ...partial };
	persist(partial);
}

/** updateSettings, resolved once main has taken the change, for a setting main itself acts on */
export async function updateSettingsSettled(partial: Partial<AppSettings>): Promise<void> {
	settings.current = { ...settings.current, ...partial };
	const n = nativeBridge();
	if (n?.setSettings) await n.setSettings(partial).catch(() => {});
	else persist(partial);
}

/**
 * Deliberately NOT routed through updateSettings: flipping this also has to start or stop the
 * loopback MCP server, which only the main process can do, and main persists the setting itself as
 * part of that. Writing it here too would just race main's own write.
 *
 * Applied optimistically so the switch responds, and rolled back if main could not bind the port.
 */
export async function setMcpEnabled(enabled: boolean): Promise<void> {
	const api = (window as unknown as { texpileNative?: { mcpSetEnabled?: (v: boolean) => Promise<unknown> } }).texpileNative;
	const before = settings.current.mcpEnabled;
	settings.current = { ...settings.current, mcpEnabled: enabled };
	try {
		await api?.mcpSetEnabled?.(enabled);
	} catch (e) {
		console.error('Failed to change AI assistant access:', e);
		settings.current = { ...settings.current, mcpEnabled: before };
	}
}

// hydrate at module load so the store holds real values before any UI writes
if (browser) void loadSettings();
