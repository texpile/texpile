// \input{drawing.tikz}: a TikZ picture kept in a file of its own
import { resolveIncludePaths } from '$lib/editor/visual/extensions/includedoc/includePaths';
import { isTikzFile } from './tikzFile';

/** the file a block names when it is that command alone */
export function tikzInputOf(text: string): string | null {
	return /^\\input\s*\{([^{}]+\.tikz)\s*\}$/i.exec(text.trim())?.[1].trim() ?? null;
}

export function tikzInputPath(baseDir: string, text: string): string | null {
	const name = tikzInputOf(text);
	return name && (resolveIncludePaths(baseDir, name, 'input').find(isTikzFile) ?? null);
}
