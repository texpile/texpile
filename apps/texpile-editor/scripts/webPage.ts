// the browser version's own page, src/web/index.html in place of the app's, with the sizes its loading bar counts
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin, Rolldown } from 'vite';

const FIRST_VIEW = ['/src/main.ts', '/src/views/SessionRoute.svelte'];

/** the chunks a page loads before it can run these ones, with their stylesheets */
function filesOf(bundle: Rolldown.OutputBundle, starts: string[]): Set<string> {
	const files = new Set<string>();
	const todo = [...starts];
	while (todo.length) {
		const name = todo.pop()!;
		if (files.has(name)) continue;
		files.add(name);
		const file = bundle[name];
		if (file?.type !== 'chunk') continue;
		todo.push(...file.imports, ...(file.viteMetadata?.importedCss ?? []));
		// a parser's wasm is awaited by the chunk that names it
		for (const asset of file.viteMetadata?.importedAssets ?? []) if (asset.endsWith('.wasm')) todo.push(asset);
	}
	return files;
}

function chunkOf(bundle: Rolldown.OutputBundle, source: string): string {
	const chunk = Object.values(bundle).find((file) => file.type === 'chunk' && file.facadeModuleId?.endsWith(source));
	if (!chunk) throw new Error(`web-page: no chunk for ${source}`);
	return chunk.fileName;
}

export function webPage(root: string): Plugin[] {
	return [
		{
			name: 'web-page',
			transformIndexHtml: { order: 'pre', handler: () => fs.readFileSync(path.join(root, 'src/web/index.html'), 'utf8') }
		},
		{
			name: 'web-page-sizes',
			apply: 'build',
			transformIndexHtml(_html, { bundle, chunk: start }) {
				if (!bundle || !start) return;
				const sizes: Record<string, number> = {};
				const starts = [start.fileName, ...FIRST_VIEW.map((source) => chunkOf(bundle, source))];
				for (const name of filesOf(bundle, starts)) {
					const file = bundle[name];
					if (file) sizes[path.posix.basename(name)] = gzipSync(file.type === 'chunk' ? file.code : file.source).length;
				}
				return [
					{
						tag: 'script',
						attrs: { type: 'application/json', id: 'first-view-files' },
						children: JSON.stringify(sizes),
						injectTo: 'body-prepend'
					}
				];
			}
		}
	];
}
