import { collabGuest } from '$lib/collab/guestStore.svelte';
import { hostEngine } from '$lib/collab/parse/followParseContext.svelte';
import { box } from '$lib/runes/box.svelte';
import { DEFAULT_COMPILE_COMMAND } from '$lib/settings';
import { detectEngine, isEngine, type Engine } from '$lib/workspace/compileCommand';

/** a TikZ figure is drawn by pdfLaTeX or LuaLaTeX, on the desktop too */
export type FigureTexEngine = Exclude<Engine, 'xelatex'>;

const KEY = 'texpile:browserEngine:';

function storedEngine(project: string): Engine | null {
	const stored = localStorage.getItem(KEY + project);
	return isEngine(stored) ? stored : null;
}

/** what this visitor picked, since localStorage does not signal */
const picked = box<{ project: string; engine: Engine } | null>(null);

/** the visitor's pick for the project, else the engine of its compile command, else the desktop app's default */
export function browserEngine(): Engine {
	const project = collabGuest.folderName;
	const pick = picked.current?.project === project ? picked.current.engine : storedEngine(project);
	return pick ?? hostEngine.current ?? detectEngine(DEFAULT_COMPILE_COMMAND) ?? 'lualatex';
}

export function pickBrowserEngine(engine: Engine): void {
	const project = collabGuest.folderName;
	picked.current = { project, engine };
	localStorage.setItem(KEY + project, engine);
}

export function figureEngine(): FigureTexEngine {
	return browserEngine() === 'pdflatex' ? 'pdflatex' : 'lualatex';
}
