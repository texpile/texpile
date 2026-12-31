// the engines as the app runs them, and as scripts/texlive/web/lualatex.mjs runs them to make their files
import type { Engine } from '$lib/workspace/compileCommand';

/** the engines compiled for the browser; a paper for XeLaTeX compiles with LuaLaTeX */
export type BrowserTexEngine = Exclude<Engine, 'xelatex'>;

/** `bundle` names the engine's program and the bundle of its format, `bytes` the program unpacked, for the download's share */
export const TEX_ENGINES: Record<BrowserTexEngine, { bundle: string; bytes: number; format: string; command: string[] }> = {
	pdflatex: {
		bundle: 'pdftex',
		bytes: 1_342_957,
		format: '/texlive/texmf-var/web2c/pdftex/pdflatex.fmt',
		// there is no shell to run; off outright, every paper with a picture gets a warning from epstopdf
		command: ['pdflatex', '--progname=pdflatex', '--shell-restricted']
	},
	lualatex: {
		bundle: 'luahbtex',
		bytes: 4_924_684,
		format: '/texlive/texmf-var/web2c/luahbtex/lualatex.fmt',
		command: ['luahblatex', '--progname=lualatex', '--shell-restricted', '--nosocket']
	}
};

export const TEX_ENV = {
	TEXMFDIST: '/texlive/texmf-dist',
	TEXMFVAR: '/texlive/texmf-var',
	TEXMFSYSVAR: '/texlive/texmf-var',
	TEXMFCNF: '/texlive/texmf-dist/web2c',
	TEXMFCACHE: '/texlive/texmf-var',
	XDG_CONFIG_HOME: '/config',
	TEXMFLOG: '/tmp/texmf.log'
};

/** busytex restores the engine's static data from this much of the heap after every run */
export const HEAP_START = 2 ** 26;

/** every TeX Live file's time: luaotfload drops the cache of a font whose time has changed */
export const TEXLIVE_FILE_TIME = 1e12;
