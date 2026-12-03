import { remoteBuild } from '$lib/mirror/remoteBuild.svelte';
import { compileConfig } from './projectConfigSync.svelte';
import { resolveCompileCommand } from './compileResolve';
import { isTypstCommand } from './typstCommand';
import { mainFile } from './workspaceStore';

/** which build Compile runs: the live LaTeX engine, the Typst preview, the project's command in a terminal, or the mirrored project's own compiler */
export type CompileLane = 'live' | 'typst-preview' | 'terminal' | 'remote';

// the same order startCompile takes them in
export function compileLane(): CompileLane {
	if (remoteBuild.current) return 'remote';
	const cmd = resolveCompileCommand(mainFile.current).trim();
	const typst = isTypstCommand(cmd);
	if (compileConfig.current.latex.liveMode && !typst) return 'live';
	if (compileConfig.current.typst.preview && typst) return 'typst-preview';
	return 'terminal';
}
