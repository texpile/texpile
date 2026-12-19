// the standard classes' sizes at 10pt, against \normalsize
const SCALES: Record<string, number> = {
	tiny: 0.5,
	scriptsize: 0.7,
	footnotesize: 0.8,
	small: 0.9,
	normalsize: 1,
	large: 1.2,
	Large: 1.44,
	LARGE: 1.728,
	huge: 2.074,
	Huge: 2.488
};

function withoutComments(source: string): string {
	return source.replace(/\\[^]|%[^\n]*/g, (match) => (match[0] === '%' ? '' : match));
}

/** the size the last switch in `source` leaves, or null with none */
export function sizeSwitchScale(source: string): number | null {
	let scale: number | null = null;
	for (const [, name] of withoutComments(source).matchAll(/\\([a-zA-Z]+)(?![a-zA-Z])/g))
		if (Object.hasOwn(SCALES, name)) scale = SCALES[name];
	return scale;
}

// the editor draws LaTeX's default 6pt as 0.5em
const EM_PER_UNIT: Record<string, number> = { pt: 1 / 12, em: 10 / 12, ex: 4.3 / 12, mm: 2.845 / 12 };

/** the cell padding a \setlength of \tabcolsep in `source` sets, or null with none */
export function tabcolsepPad(source: string): string | null {
	const set = [...withoutComments(source).matchAll(/\\setlength\s*\{?\s*\\tabcolsep\s*\}?\s*\{\s*([\d.]+)\s*(pt|em|ex|mm)\s*\}/g)].pop();
	return set ? `${+(parseFloat(set[1]) * EM_PER_UNIT[set[2]]).toFixed(3)}em` : null;
}
