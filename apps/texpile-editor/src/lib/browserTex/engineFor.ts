// which of the browser's engines a paper gets: pdfLaTeX, and LuaLaTeX where the paper cannot do without it
import { hostEngine } from '$lib/collab/parse/followParseContext.svelte';
import { packageUsesIn } from '$lib/languages/latex/intellisense/packages/packageUses';
import { loadFiles } from '$lib/languages/latex/knowledge/loadedFiles';
import { blankComments } from '$lib/languages/latex/texCode';
import { gatherProjectMacros } from '$lib/workspace/project';
import type { BrowserTexEngine } from './texEngines';
import type { ProjectFiles } from './warmTex';

const MAGIC_COMMENT = /^\s*%\s*!\s*TEX\s+(?:TS-)?program\s*=\s*(\w+)/im;
// a preamble that asks which engine runs has a branch for pdfLaTeX
const ASKS_ENGINE = /\\(?:if(?:PDFTeX|pdftex|LuaTeX|luatex|XeTeX|xetex|TUTeX|tutex)|sys_if_engine)/;
const NEEDS_LUA = /\\(?:directlua|RequireLuaTeX|RequireXeTeX|RequireTUTeX)(?![a-zA-Z])/;

export async function engineFor(main: string, files: ProjectFiles): Promise<BrowserTexEngine> {
	function read(path: string): Promise<string> {
		const text = files[path.slice(1)];
		return typeof text === 'string' ? Promise.resolve(text) : Promise.reject(new Error(path));
	}
	const named = MAGIC_COMMENT.exec(await read(`/${main}`))?.[1] ?? hostEngine.current;
	if (named) return /lua|xe/i.test(named) ? 'lualatex' : 'pdflatex';
	let preamble = blankComments(await gatherProjectMacros(`/${main}`, '/', read));
	for (const { name } of packageUsesIn(preamble)) {
		const ownClass = files[name.replace(/^class-/, '') + '.cls'];
		if (typeof ownClass === 'string') preamble += blankComments(ownClass);
	}
	if (ASKS_ENGINE.test(preamble)) return 'pdflatex';
	if (NEEDS_LUA.test(preamble)) return 'lualatex';
	const loaded = await loadFiles(packageUsesIn(preamble), [], 'pdflatex');
	const refused = loaded.some(({ layers }) => {
		const engines = layers.reduce<string[] | undefined>((known, layer) => layer.engines ?? known, undefined);
		return engines && !engines.includes('pdflatex');
	});
	return refused ? 'lualatex' : 'pdflatex';
}
