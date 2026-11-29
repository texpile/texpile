import type { Node as PMNode } from 'prosemirror-model';

// LaTeX's own limits: four itemize and four enumerate levels, six lists in all, else "Too deeply nested"
export function latexListNestingFits(lists: readonly PMNode[]): boolean {
	if (lists.length > 6) return false;
	const levels = new Map<string, number>();
	for (const list of lists) {
		const env = String(list.attrs.envName ?? (list.attrs.kind === 'ordered' ? 'enumerate' : 'itemize'));
		const level = (levels.get(env) ?? 0) + 1;
		if (level > 4 && (env === 'itemize' || env === 'enumerate')) return false;
		levels.set(env, level);
	}
	return true;
}
