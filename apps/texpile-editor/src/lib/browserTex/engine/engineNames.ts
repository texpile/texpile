import type { Engine } from '$lib/workspace/compileCommand';

export const ENGINE_NAMES: Record<Engine, string> = { lualatex: 'LuaLaTeX', pdflatex: 'pdfLaTeX', xelatex: 'XeLaTeX' };

/** the engine a package asked for when it refused the one that ran */
export function engineWanted(log: string): Engine | null {
	if (/^! .*(XeTeX is required|requires XeTeX)/m.test(log)) return 'xelatex';
	// fontspec takes either
	return /^! .*(LuaTeX is required|requires (LuaTeX|either XeTeX or))/m.test(log) ? 'lualatex' : null;
}
