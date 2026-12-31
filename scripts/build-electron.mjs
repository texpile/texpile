// Bundles the Electron main process into app.js, preload.js and helperWorker.js (the last two
// must stay their own files: Electron loads them by path). tsc handles type-checking; this only emits.
//
// Used by BOTH `electron:build` (dev, --dev) and `electron:build:prod`. That matters: dev used to
// run plain `tsc -p electron`, which emits per-file CJS and leaves every dependency as a runtime
// require(). An ESM-only package therefore packaged fine and killed the app on launch in dev only
// (ERR_REQUIRE_ESM) - a whole class of failure that existed purely because the two paths disagreed
// about module resolution. Same bundler for both, same behaviour.
//
// --dev keeps the output readable and mapped, so a main-process stack trace points at real source.
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

const dev = process.argv.includes('--dev');
const ROOT = join(import.meta.dirname, '..');
const DIST = join(ROOT, 'electron', 'dist');
const AGENTS = join(ROOT, 'electron', 'agents');
const DIALOG = join(ROOT, 'electron', 'dialog');
const DIALOG_BIN = join(ROOT, 'electron', 'dialog-bin');

// stale output (including per-file tsc emits from an older checkout) must not linger next to the bundle
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
rmSync(AGENTS, { recursive: true, force: true });

buildSync({
	// app.js, not main.js: main.js is the shim below, and the entry script is already compiled by
	// the time it can turn the compile cache on
	entryPoints: {
		app: join(ROOT, 'electron', 'src', 'main.ts'),
		preload: join(ROOT, 'electron', 'src', 'preload.ts'),
		// the helper thread (git, workspace watcher); the Worker loads it by path
		helperWorker: join(ROOT, 'electron', 'src', 'helper', 'helperWorker.ts')
	},
	outdir: DIST,
	bundle: true,
	platform: 'node',
	format: 'cjs',
	// the exact Node inside the Electron we ship (43 bundles 24.18.1), not a year-based guess:
	// nothing here ever runs anywhere else, so every syntax lowering esbuild would do for an older
	// runtime is dead weight
	target: 'node24',
	minify: !dev,
	// keep third-party @license/@preserve comments; ordinary comments are stripped
	legalComments: 'inline',
	// inline rather than a .map file: electron-builder's `files` excludes **/*.map, and a dev build
	// is never packaged anyway, so there is nothing to keep them out of
	sourcemap: dev ? 'inline' : false,
	// node-pty is native, dlopen'd from asar.unpacked at runtime; simple-git is pure JS and bundles in
	external: ['electron', 'node-pty']
});
// The ACP adapters for agents that do not speak it themselves, one file each, run by Electron as plain
// Node (ai/acp/acpAgents.ts). ESM as published. Each runs the reader's own CLI, named by CODEX_PATH or
// CLAUDE_CODE_EXECUTABLE, so the copies of those CLIs the packages pull in (hundreds of MB) stay out
buildSync({
	entryPoints: {
		'codex-acp': join(ROOT, 'node_modules', '@agentclientprotocol', 'codex-acp', 'dist', 'index.js'),
		'claude-agent-acp': join(ROOT, 'node_modules', '@agentclientprotocol', 'claude-agent-acp', 'dist', 'index.js')
	},
	outdir: AGENTS,
	outExtension: { '.js': '.mjs' },
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node24',
	minify: !dev,
	legalComments: 'inline',
	// bundled CommonJS inside calls require; ESM has none of its own
	banner: { js: "import { createRequire as __texpileRequire } from 'node:module'; const require = __texpileRequire(import.meta.url);" },
	external: ['@openai/codex', '@openai/codex-*', '@anthropic-ai/claude-agent-sdk-*']
});
// V8 throws away the bytecode it compiled for app.js at exit, so every launch recompiles ~800KB
// of main-process JS from source. This caches it to disk instead. Its own file because Node
// compiles the entry script before the entry script can run.
//
// The directory has to be spelled out rather than taken from appIdentity: requiring anything from
// the bundle here would compile it, which is the thing being cached. Keep it in step with the
// userData path there.
writeFileSync(
	join(DIST, 'main.js'),
	`const { enableCompileCache } = require('node:module');
const { app } = require('electron');
const path = require('node:path');
try {
	enableCompileCache(path.join(app.getPath('appData'), 'texpile-desktop', 'compile-cache'));
} catch {
	// an unwritable cache dir only costs the recompile it would have saved
}
require('./app.js');
`
);
// The Windows file dialog helper (windows/windowsFileDialog.ts), compiled with the C# compiler every Windows has
if (process.platform === 'win32') {
	const csc = join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
	if (!existsSync(csc)) throw new Error(`build-electron: no C# compiler at ${csc}`);
	rmSync(DIALOG_BIN, { recursive: true, force: true });
	mkdirSync(DIALOG_BIN, { recursive: true });
	execFileSync(
		csc,
		[
			'/nologo',
			'/optimize+',
			'/target:winexe',
			`/win32manifest:${join(DIALOG, 'FileDialog.manifest')}`,
			`/out:${join(DIALOG_BIN, 'FileDialog.exe')}`,
			join(DIALOG, 'FileDialog.cs')
		],
		{ stdio: 'inherit' }
	);
}
console.log(
	`build-electron: bundled ${dev ? 'app.js, preload.js and helperWorker.js (dev: unminified, inline sourcemaps)' : '+ minified app.js, preload.js and helperWorker.js'} + main.js shim + ACP adapters`
);
