import { hostEngine } from '$lib/collab/parse/followParseContext.svelte';
import { DEFAULT_COMPILE_COMMAND } from '$lib/settings';
import { detectEngine } from '$lib/workspace/compileCommand';
import type { BrowserTexEngine } from './texEngines';

/** the engine of the project's compile command, or of the desktop app's default one where the project's names none */
export function browserEngine(): BrowserTexEngine {
	const engine = hostEngine.current ?? detectEngine(DEFAULT_COMPILE_COMMAND);
	return engine === 'pdflatex' ? 'pdflatex' : 'lualatex';
}
