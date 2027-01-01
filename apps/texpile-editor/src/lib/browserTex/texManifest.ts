/** pack.mjs's manifest.json. A file's second field is '' for the core bundle, a package name for its bundle, or a
 *  byte offset into glyphs.pack */
export type TexManifest = {
	files: Record<string, [size: number, holder: string | number]>;
	bundles: Record<string, { deps: string[]; bytes: number }>;
	/** `\usepackage{x}` and `\documentclass{x}` name, x.cls for a class, to the package that holds it */
	owner: Record<string, string>;
	/** unpacked sizes of biber.wasm and biber.bundle */
	biber: { program: number; files: number };
};

const LOADS = /\\(documentclass|usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;

/** the files a source's \usepackage and \documentclass lines name, comments left out */
export function filesLoaded(source: string): string[] {
	const code = source.replace(/(^|[^\\])%.*$/gm, '$1');
	return [...code.matchAll(LOADS)].flatMap(([, command, list]) => {
		const extension = command === 'documentclass' ? '.cls' : '.sty';
		return list.split(',').map((name) => name.trim() + extension);
	});
}

function ownerOf(file: string, manifest: TexManifest): string | undefined {
	return manifest.owner[file.replace(/\.sty$/, '')];
}

/** the engine's own packages and the ones a project's sources load, with everything those load, as named in the manifest */
export function packagesLoaded(sources: string[], manifest: TexManifest, engineBundle: string): string[] {
	const found = new Set([engineBundle]);
	for (const file of sources.flatMap(filesLoaded)) {
		const owner = ownerOf(file, manifest);
		if (owner) found.add(owner);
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

/** the bundles a run over these sources starts with, '' for the core */
export function bundlesLoaded(sources: string[], manifest: TexManifest, engineBundle: string): string[] {
	return ['', ...packagesLoaded(sources, manifest, engineBundle).filter((name) => manifest.bundles[name]?.bytes)];
}

export function bundleSize(name: string, manifest: TexManifest): number {
	if (name) return manifest.bundles[name].bytes;
	return Object.values(manifest.files).reduce((sum, [size, holder]) => (holder === '' ? sum + size : sum), 0);
}

export function bundleUrl(name: string, base: string): string {
	return name ? `${base}packages/${name}.bundle` : `${base}core.bundle`;
}
