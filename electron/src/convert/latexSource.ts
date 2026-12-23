// What pandoc reads for a .tex file: the file itself, or a chapter inside its main file's preamble
const BEGIN = '\\begin{document}';

/** the chapter as a document of its own, with the main file's macros and bibliography */
export function chapterAsDocument(chapter: string, main: string): string {
	const at = main.indexOf(BEGIN);
	if (at < 0) return chapter;
	const bibliography = /^[^%\n]*(\\bibliography\{[^}]*\})/m.exec(main.slice(at))?.[1] ?? '';
	return `${main.slice(0, at)}${BEGIN}\n${chapter}\n${bibliography}\n\\end{document}\n`;
}

export function isWholeDocument(latex: string): boolean {
	return /^[^%\n]*\\(?:documentclass\b|begin\{document\})/m.test(latex);
}

/** the folders of \graphicspath, which pandoc does not read */
export function graphicsPaths(latex: string): string[] {
	const groups = /^[^%\n]*\\graphicspath\s*\{((?:\s*\{[^{}]*\})+)\s*\}/m.exec(latex)?.[1] ?? '';
	return [...groups.matchAll(/\{([^{}]*)\}/g)].map((g) => g[1].trim());
}
