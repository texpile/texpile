// the browser version's first screen: a bar for the files the first view waits for, drawn before any of them runs
import { gzipSync } from 'node:zlib';
import type { Plugin, Rolldown } from 'vite';

const FIRST_VIEW = '/src/views/SessionRoute.svelte';

/** the chunks a page loads before it can run these ones, with their stylesheets */
function filesOf(bundle: Rolldown.OutputBundle, starts: Rolldown.OutputChunk[]): Set<string> {
	const files = new Set<string>();
	const todo = starts.map((chunk) => chunk.fileName);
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

// the colors are the default theme's, until app.css brings the reader's own
const STYLE = `
#loading { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
	font: 14px/20px system-ui, Geneva; font-variant-numeric: tabular-nums; color: oklch(0.3863 0.01 243.95 / 0.6);
	background: var(--color-surface-50-950, oklch(0.9851 0 none)); opacity: 0; animation: loading-in 0.2s 0.3s forwards }
#loading div { width: 240px; height: 4px; margin: 28px 0 12px; border-radius: 9px; overflow: hidden;
	background: var(--color-surface-200-800, oklch(0.8485 0.01 247.93)) }
#loading i { display: block; width: 0; height: 100%; border-radius: 9px;
	background: var(--color-primary-500, oklch(0.6266 0.19 252.79)); transition: width var(--motion-normal, 200ms) }
.dark #loading { color: oklch(0.9851 0 0 / 0.6); background: var(--color-surface-50-950, oklch(0.3863 0.01 243.95)) }
.dark #loading div { background: var(--color-surface-200-800, oklch(0.4884 0.02 251.01)) }
#loading button { padding: 0; border: 0; background: none; font: inherit; color: var(--color-primary-500, oklch(0.6266 0.19 252.79)); cursor: pointer }
@keyframes loading-in { to { opacity: 1 } }
`;

const APP_TAGS = /\s*<(?:script type="module"[^>]*><\/script|link rel="(?:modulepreload|stylesheet)"[^>]*)>/g;

const loadingScreen = (files: string, tags: string) => `<style>${STYLE}</style>
<div id="loading" role="progressbar" aria-label="Texpile" data-files="${files}">
	<img src="./favicon.svg" width="44" height="42" alt="" />
	<div><i></i></div>
	<span>0%</span>
	<template>${tags}</template>
</div>
<script src="./loading-bar.js"></script>`;

export function webLoadingBar(): Plugin {
	return {
		name: 'web-loading-bar',
		apply: 'build',
		transformIndexHtml: {
			order: 'post',
			handler(html, { bundle, chunk: entry }) {
				if (!bundle || !entry) return;
				const view = Object.values(bundle).find((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith(FIRST_VIEW));
				if (view?.type !== 'chunk') throw new Error(`web-loading-bar: no chunk for ${FIRST_VIEW}`);
				const sizes: Record<string, number> = {};
				for (const name of filesOf(bundle, [entry, view])) {
					const file = bundle[name];
					if (file) sizes[name.slice(name.lastIndexOf('/') + 1)] = gzipSync(file.type === 'chunk' ? file.code : file.source).length;
				}
				// the browser would fetch these ahead of the bar's own script, which starts them once the bar is on screen
				const tags = (html.match(APP_TAGS) ?? []).map((tag) => tag.trim());
				const known = tags.join();
				const more = Object.keys(sizes)
					.filter((name) => name.endsWith('.js') && !known.includes(name))
					.map((name) => `<link rel="modulepreload" crossorigin href="./assets/${name}">`);
				const files = JSON.stringify(sizes).replaceAll('"', '&quot;');
				const screen = loadingScreen(files, [...tags, ...more].join('\n'));
				return html.replace(APP_TAGS, '').replace('<body>', () => `<body>\n${screen}`);
			}
		}
	};
}
