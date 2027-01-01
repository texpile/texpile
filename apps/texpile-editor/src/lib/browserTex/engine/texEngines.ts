// the engines as the app runs them, and as scripts/texlive/web/lualatex.mjs runs them to make their files
import type { Engine } from '$lib/workspace/compileCommand';

/** XeTeX's list of the fonts by name, which the vendor-texlive-web workflow makes with FONTS_CONF */
export const FONT_NAMES = '/texlive/texmf-var/fontconfig';

export const FONTS_CONF = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
	<dir>/texlive/texmf-dist/fonts/opentype</dir>
	<dir>/texlive/texmf-dist/fonts/truetype</dir>
	<cachedir>${FONT_NAMES}</cachedir>
</fontconfig>
`;

/** `bundle` names the engine's program and the bundle of its format, `bytes` the program unpacked, for the download's share */
export const TEX_ENGINES: Record<Engine, { bundle: string; bytes: number; format: string; command: string[] }> = {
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
	},
	xelatex: {
		bundle: 'xetex',
		bytes: 8_870_656,
		format: '/texlive/texmf-var/web2c/xetex/xelatex.fmt',
		// a page goes through xdvipdfmx once the passes are done, as latexmk runs it
		command: ['xelatex', '--progname=xelatex', '--shell-restricted', '--no-pdf']
	}
};

export const TEX_ENV = {
	TEXMFDIST: '/texlive/texmf-dist',
	TEXMFVAR: '/texlive/texmf-var',
	TEXMFSYSVAR: '/texlive/texmf-var',
	TEXMFCNF: '/texlive/texmf-dist/web2c',
	TEXMFCACHE: '/texlive/texmf-var',
	XDG_CONFIG_HOME: '/config',
	FONTCONFIG_FILE: `${FONT_NAMES}/fonts.conf`,
	TEXMFLOG: '/tmp/texmf.log'
};

/** busytex restores the engine's static data from this much of the heap after every run */
export const HEAP_START = 2 ** 26;

/** every TeX Live file's time: luaotfload drops the cache of a font whose time has changed */
export const TEXLIVE_FILE_TIME = 1e12;
