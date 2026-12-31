// texpile:layout - every piece of layout/appearance memory, one versioned blob.
//
// These were once spread over five bare localStorage keys and seven settings.json fields; the
// split followed which era of the code wrote them, not any rule. The rule now: layout memory is
// renderer-only and losable (a cleared blob costs a sidebar width, nothing more), so it lives in
// localStorage - settings.json stays for what the MAIN process reads or a human might hand-edit.
//
// Reactive via one svelte store so consumers (the PDF viewer's dark-pages filter, the theme) can
// react to Preferences changes; writes are whole-blob and synchronous.
//
// NOTE: app.html's pre-paint script reads this key directly (theme, to avoid a flash); keep the
// `theme` field's name and values in step with it.

import { box } from '$lib/runes/box.svelte';

export type LayoutState = {
	v: 1;
	/** appearance choice; `resolvedMode` in lib/theme.ts turns 'system' into light/dark */
	theme: 'light' | 'dark' | 'system';
	/** the Skeleton theme on <html data-theme>: 'theme' is the bundled default, a preset name loads
	 *  /themes/<name>.css */
	themeName: string;
	viewMode: 'visual' | 'source' | 'diff';
	diffLayout: 'unified' | 'split';
	sidebarOpen: boolean;
	sidebarWidth: number;
	/** table-of-contents share of the sidebar height (0..1) */
	tocFraction: number;
	/** the timeline's share of the source control panel (0..1) */
	historyFraction: number;
	/** the explorer's Contents and Scratch pad sections, open or folded to their headers */
	contentsOpen: boolean;
	scratchPadOpen: boolean;
	/** the start screen's recent folders and shared projects, open or folded to their headers */
	recentFoldersOpen: boolean;
	sharedProjectsOpen: boolean;
	/** the scratch pad's text box in px */
	scratchPadHeight: number;
	pdfPaneOpen: boolean;
	/** preview width as a fraction of window width, so it stays proportional across resizes */
	pdfPaneFraction: number;
	terminalVisible: boolean;
	terminalHeight: number;
	terminalShrink: boolean;
	/** PDF pages drawn inverted in dark mode, by the switch on the preview's toolbar */
	pdfDarkPages: boolean;
	/** the same switch as set in light mode, kept apart so each theme remembers its own */
	pdfDarkPagesInLight: boolean;
	/** the preview as two views of the PDF, top and bottom */
	pdfSplit: boolean;
	/** the top view's share of the split preview (0..1) */
	pdfSplitFraction: number;
	/** the zoom the PDF viewer last had, which the next one opens at */
	pdfZoom: number | 'width' | 'page';
	/** editor text zoom (1 = 100%); distinct from settings.uiZoom, the whole-window factor */
	editorZoom: number;
	/** render the editor in a paper-like container */
	pageView: boolean;
	previewVisible: boolean;
	/** the floating format bar shows every control on two rows rather than one row and a chevron */
	formatBarExpanded: boolean;
	/** the Agent panel: a tab of the Bottom Panel, or a column at the window's right edge */
	agentPlace: 'bottom' | 'side';
	agentSideOpen: boolean;
	agentSideWidth: number;
};

const KEY = 'texpile:layout';

const DEFAULTS: LayoutState = {
	v: 1,
	theme: 'system',
	themeName: 'theme',
	viewMode: 'visual',
	diffLayout: 'unified',
	sidebarOpen: true,
	sidebarWidth: 256,
	tocFraction: 0.5,
	historyFraction: 0.5,
	contentsOpen: true,
	scratchPadOpen: true,
	recentFoldersOpen: true,
	sharedProjectsOpen: false,
	scratchPadHeight: 112,
	pdfPaneOpen: false,
	pdfPaneFraction: 0.4,
	terminalVisible: false,
	terminalHeight: 240,
	terminalShrink: false,
	pdfDarkPages: false,
	pdfDarkPagesInLight: false,
	pdfSplit: false,
	pdfSplitFraction: 0.5,
	pdfZoom: 'width',
	editorZoom: 1,
	pageView: false,
	previewVisible: true,
	formatBarExpanded: false,
	agentPlace: 'bottom',
	agentSideOpen: false,
	agentSideWidth: 400
};

function read(): LayoutState {
	if (typeof localStorage === 'undefined') return { ...DEFAULTS };
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<LayoutState> | null;
		if (raw && raw.v === 1) return { ...DEFAULTS, ...raw, v: 1 };
	} catch {
		/* corrupted: defaults - nothing here is worth failing over */
	}
	return { ...DEFAULTS };
}

/** reactive layout state, hydrated synchronously at module load. */
export const layout = box<LayoutState>(read());

/** merge a partial update and persist it. */
export function updateLayout(partial: Partial<Omit<LayoutState, 'v'>>): void {
	const next = { ...layout.current, ...partial, v: 1 as const };
	layout.current = next;
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.setItem(KEY, JSON.stringify(next));
	} catch {
		/* quota or storage disabled */
	}
}
