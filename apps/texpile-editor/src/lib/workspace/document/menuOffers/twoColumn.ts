const TWO_COLUMN_CLASSES = new Set(['IEEEtran', 'IEEEconf', 'sig-alternate', 'aa']);

/** whether the class sets the body in two columns, which is when figure* means anything */
export function isTwoColumn(preamble: string): boolean {
	const match = /\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(preamble);
	if (!match) return false;
	const options = (match[1] ?? '').split(',').map((o) => o.trim());
	if (options.includes('onecolumn')) return false;
	if (options.includes('twocolumn')) return true;
	if (match[2].trim() === 'acmart') return options.some((o) => /^sig(conf|plan)$/.test(o));
	return TWO_COLUMN_CLASSES.has(match[2].trim());
}

const TYPST_COLUMNS = /#set\s+page\s*\([^)]*\bcolumns\s*:\s*([2-9])|#show\s*:\s*columns\.with\(\s*([2-9])/;

/** whether a .typ file sets its pages in two columns or more */
export function isTypstTwoColumn(source: string): boolean {
	return TYPST_COLUMNS.test(source);
}
