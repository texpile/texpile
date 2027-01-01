import { isPackageFile, missingSupportFiles, unbrokenLog } from '../../../../../../electron/src/texlive/texlivePackages';

// the files a run's log says TeX could not find, each as the names TeX Live may hold it under
// a figure's errors come without TeX's `! `
const PACKAGE_FILE = /^(?:! )?LaTeX Error: File `([^']+)' not found\./gm;
const METRICS = /^(?:! )?Font .*?=([^\s=]+)(?: at \S+| scaled \d+)? not loadable/gm;
const FONT = /The font "([^"]+)" cannot be\s+found/g;
const TYPE1_FONT = /\bfont (\S+) at \d+ not found/gi;
// TeX's own \input, which packages load their .tex files with
const TEX_INPUT = /^(?:! )?I can't find file `([^']+)'/gm;
const LUA_MODULE = /module '([^']+)' not found/g;

function names(log: string, message: RegExp, files: (name: string) => string[]): string[][] {
	return [...log.matchAll(message)].map(([, name]) => files(name));
}

/** a font's own file, or the regular one of a family: Source Sans Pro is SourceSansPro-Regular.otf */
function fontFiles(font: string): string[] {
	const file = font.includes('-') ? font : `${font.replaceAll(' ', '')}-Regular`;
	return [...new Set([font, `${font}.otf`, `${font}.ttf`, `${file}.otf`, `${file}.ttf`])];
}

function inputNames(name: string): string[] {
	return /\.\w+$/.test(name) ? [name] : [`${name}.tex`];
}

/** a file the `sources` name themselves is the writer's own */
export function missingFiles(brokenLog: string, sources: string[] = []): string[][] {
	const log = unbrokenLog(brokenLog);
	const found = [
		...names(log, PACKAGE_FILE, (name) => [name]).filter(([name]) => isPackageFile(name)),
		...missingSupportFiles(log).map((file) => [file]),
		...names(log, TEX_INPUT, inputNames).filter(([name]) => !sources.some((text) => text.includes(name.replace(/\.tex$/, '')))),
		...names(log, TYPE1_FONT, (name) => [`${name}.pfb`]),
		...names(log, METRICS, (name) => [`${name}.tfm`]),
		...names(log, FONT, fontFiles),
		...names(log, LUA_MODULE, (name) => [`${name}.lua`])
	];
	return [...new Map(found.map((files) => [files[0], files])).values()];
}
