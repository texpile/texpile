import { isPackageFile } from '../../../../../../electron/src/texlive/texlivePackages';

// the files a run's log says TeX could not find, each as the names TeX Live may hold it under
const LOG_LINE = 79;

// a figure's errors come without TeX's `! `
const PACKAGE_FILE = /^(?:! )?LaTeX Error: File `([^']+)' not found\./gm;
const METRICS = /^(?:! )?Font .*?=([^\s=]+)(?: at \S+| scaled \d+)? not loadable/gm;
const FONT = /The font "([^"]+)" cannot be\s+found/g;
const LUA_MODULE = /module '([^']+)' not found/g;

function names(log: string, message: RegExp, files: (name: string) => string[]): string[][] {
	return [...log.matchAll(message)].map(([, name]) => files(name));
}

export function missingFiles(brokenLog: string): string[][] {
	const log = brokenLog.replace(new RegExp(`^(.{${LOG_LINE}})\\n`, 'gm'), '$1');
	const found = [
		...names(log, PACKAGE_FILE, (name) => [name]).filter(([name]) => isPackageFile(name)),
		...names(log, METRICS, (name) => [`${name}.tfm`]),
		...names(log, FONT, (name) => [name, `${name}.otf`, `${name}.ttf`]),
		...names(log, LUA_MODULE, (name) => [`${name}.lua`])
	];
	return [...new Map(found.map((files) => [files[0], files])).values()];
}
