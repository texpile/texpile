/** pack.mjs's manifest.json. A file's second field is '' for the core bundle, a package name for its bundle, or a
 *  byte offset into glyphs.pack */
export type TexManifest = {
	files: Record<string, [size: number, holder: string | number]>;
	bundles: Record<string, { deps: string[]; bytes: number }>;
	/** `\usepackage{x}` and `\documentclass{x}` name, x.cls for a class, to the package that holds it */
	owner: Record<string, string>;
};

const LOADS = /\\(?:documentclass|usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;

/** the engine's own packages and the ones a project's sources load, with everything those load, as named in the manifest */
export function packagesLoaded(sources: string[], manifest: TexManifest, engineBundle: string): string[] {
	const found = new Set([engineBundle]);
	for (const source of sources) {
		const code = source.replace(/(^|[^\\])%.*$/gm, '$1');
		for (const [, list] of code.matchAll(LOADS))
			for (const name of list.split(',')) {
				const owner = manifest.owner[name.trim()] ?? manifest.owner[name.trim() + '.cls'];
				if (owner) found.add(owner);
			}
	}
	const todo = [...found];
	while (todo.length)
		for (const dep of manifest.bundles[todo.pop()!]?.deps ?? [])
			if (!found.has(dep)) {
				found.add(dep);
				todo.push(dep);
			}
	return [...found];
}
