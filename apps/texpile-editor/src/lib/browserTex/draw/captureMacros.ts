// pdfTeX's side of a figure's drawing, as electron/lua/tikzcap.lua is LuaTeX's: pgf's operators, colors, images and marks
// go into a DVI page as \special, in order with the glyphs and rules, and what has no place on it into work/result.txt

export const RESULT_FILE = 'work/result.txt';
export const IMAGES_FILE = 'work/images.tex';

/** pdfTeX has the names; hyperref's links would be whatsits a DVI page has no room for */
export const BEFORE_PREAMBLE = '\\PassOptionsToPackage{draft}{hyperref}\n';

const TRANSFORM = String.raw`
\newwrite\tc@out
\def\tc@note#1{\immediate\write\tc@out{#1}}
\def\tc@transform#1#2{\pgfgettransformentries\tc@a\tc@b\tc@c\tc@d\tc@e\tc@f
  \tc@note{m|#1|#2|\tc@a|\tc@b|\tc@c|\tc@d|\tc@e|\tc@f|\the\pgf@xx|\the\pgf@xy|\the\pgf@yx|\the\pgf@yy}}
\def\tikzcapmark#1{\tc@transform{#1}{1}\special{tc:m #1}}
\ifdefined\tikzset\tikzset{tikzcap transform/.code={\tc@transform{#1}{0}}}\fi`;

const OPERATORS = String.raw`
\protected\def\pdfliteral#1#{\tc@literal}
\def\tc@literal#1{\special{tc:l #1}}
\def\pgfsys@invoke#1{\special{tc:l #1}}
\protected\def\pdfsave{\special{tc:l q}}
\protected\def\pdfrestore{\special{tc:l Q}}
\protected\def\pdfsetmatrix#1{\special{tc:l #1 0 0 cm}}
\newcount\tc@n
\protected\def\pdfcolorstack{\afterassignment\tc@stack\tc@n=}
\def\tc@stack#1{\csname tc@stack@#1\endcsname}
\def\tc@stack@p#1{\csname tc@stack@p#1\endcsname}
\def\tc@stack@pu sh#1{\special{tc:c 1 #1}}
\def\tc@stack@po p{\special{tc:c 2}}
\def\tc@stack@s et#1{\special{tc:c 0 #1}}
\def\tc@stack@c urrent{\special{tc:c 3}}
\pdfadjustspacing=0 \pdfprotrudechars=0`;

// a saved box is kept by its size: its contents would go into a PDF, which this run does not write
const SAVED_BOXES = String.raw`
\newcount\tc@forms
\let\pdflastxform\tc@forms
\protected\def\pdfxform#1#{\tc@form}
\long\def\tc@form#1{\@ifnextchar r{\pdfxform}{\afterassignment\tc@keepform\tc@n=}}
\def\tc@keepform{\global\advance\tc@forms1
  \expandafter\xdef\csname tc@x\the\tc@forms\endcsname{\wd\z@\the\wd\tc@n\ht\z@\the\ht\tc@n\dp\z@\the\dp\tc@n}}
\protected\def\pdfrefxform{\afterassignment\tc@placeform\tc@n=}
\def\tc@placeform{\tc@place x{\tc@n}{}}
\def\tc@place#1#2#3{\begingroup\edef\tc@size{\csname tc@#1\number#2\endcsname}%
  \setbox\z@\hbox{\special{tc:#1 \number#2|\tc@size|#3}}\tc@size\box\z@\endgroup}
\def\pgfsys@transparencygroupfrombox#1{\setbox#1=\hbox{\special{tc:G 1}\box#1\special{tc:G 0}}}`;

// pdfTeX reads an image's size only with a PDF open, and then the page cannot be DVI: the first run to meet an image
// notes its size and the next one reads it from IMAGES_FILE
const IMAGES = String.raw`
\newif\iftc@pdf
\newcount\tc@images
\let\tc@ximage\pdfximage
\protected\def\pdfximage{\global\tc@pdftrue\tc@ximage}
\ifdefined\Gread@@pdftex
  \let\tc@read\Gread@@pdftex
  \def\Gread@@pdftex#1{\tc@read{#1}\iftc@pdf\tc@note{i|#1|\Gin@attr@hash|%
    \csname #1 width\Gin@attr@hash\endcsname|\csname #1 height\Gin@attr@hash\endcsname}\fi}
\fi
\def\tc@known#1#2#3#4{\advance\tc@images1
  \expandafter\edef\csname tc@i\the\tc@images\endcsname{\wd\z@#3\ht\z@#4\dp\z@0pt}%
  \expandafter\edef\csname #1 image#2\endcsname{\noexpand\tc@place i{\the\tc@images}{\detokenize{#1}}}%
  \expandafter\def\csname #1 width#2\endcsname{#3}\expandafter\def\csname #1 height#2\endcsname{#4}}`;

const SHADINGS = String.raw`
\def\tc@shading#1#2#3{{\pgf@parsefunc{#2}%
  \tc@note{s|\the\numexpr\tc@forms+1\relax|#1|\pgf@pdfparseddomain|\pgf@pdfparsedfunction|#3}}}
\let\tc@hori\pgfsys@horishading\let\tc@vert\pgfsys@vertshading\let\tc@radial\pgfsys@radialshading
\def\pgfsys@horishading#1#2#3{\tc@shading{h}{#3}{}\tc@hori{#1}{#2}{#3}}
\def\pgfsys@vertshading#1#2#3{\tc@shading{v}{#3}{}\tc@vert{#1}{#2}{#3}}
\def\pgfsys@radialshading#1#2#3{{\pgf@process{#2}\xdef\tc@focus{\pgf@sys@tonumber\pgf@x,\pgf@sys@tonumber\pgf@y}}%
  \tc@shading{r}{#3}{\tc@focus}\tc@radial{#1}{#2}{#3}}
\def\pgfsys@@declarepattern#1#2#3#4#5#6#7#8#9{\tc@note{p|#1|#2,#3,#4,#5|\the\dimexpr#6\relax|\the\dimexpr#7\relax|%
  \pgf@sys@tonumber\pgf@xa,\pgf@sys@tonumber\pgf@ya,\pgf@sys@tonumber\pgf@xb,\pgf@sys@tonumber\pgf@yb|%
  \pgf@sys@tonumber\pgf@xc,\pgf@sys@tonumber\pgf@yc|#9|\detokenize{#8}}}`;

// \pdfoutput is 1 while TeX sets the picture, so the packages take pdfTeX's drivers, and 0 only for the page itself
const DRAW = String.raw`
\def\tc@draw{\immediate\openout\tc@out=${RESULT_FILE}\relax
  \InputIfFileExists{${IMAGES_FILE}}{}{}%
  \edef\tc@level{\the\numexpr\currentgrouplevel+1\relax}%
  \begingroup\setbox0\hbox{\input{work/picture}\unskip}\tc@finish}
\def\tc@finish{\ifnum\currentgrouplevel=\tc@level\relax
    \iftc@pdf\tc@note{a}\else
      \tc@note{b|\the\wd0|\the\ht0|\the\dp0}\pdfoutput=0 \hoffset=0pt \voffset=0pt \csname tex_shipout:D\endcsname\box0 \fi
  \else\tc@note{o}\fi\csname @@end\endcsname}`;

const PARTS = [TRANSFORM, OPERATORS, SAVED_BOXES, IMAGES, SHADINGS, DRAW];

/** dumped once per preamble; a run on that format reads the picture and stops */
export function formatJob(preamble: string): string {
	return [
		BEFORE_PREAMBLE + preamble,
		'\\nofiles\n\\begin{document}',
		'\\ifdefined\\tikzpicture\\else\\errmessage{The main file preamble needs \\string\\usepackage{tikz}}\\csname @@end\\endcsname\\fi',
		'\\makeatletter',
		...PARTS,
		'\\makeatother',
		'\\dump'
	].join('\n');
}

export const PICTURE_JOB = '\\csname tc@draw\\endcsname\n';

/** a run's notes name the images it had to open; the next run gets them as this file, or null when there is none to add */
export function imagesFile(notes: string, known: string): string | null {
	const lines = notes.split('\n').filter((line) => line.startsWith('i|'));
	const added = [...new Set(lines)]
		.map((line) => line.slice(2).split('|'))
		.map(([file, hash, width, height]) => `\\tc@known{${file}}{${hash}}{${width}}{${height}}\n`)
		.filter((line) => !known.includes(line));
	return added.length ? `\\makeatletter\n${known.replace(/\\makeat\w+\n/g, '')}${added.join('')}\\makeatother\n` : null;
}
