/** a field as a one-line input shows it: TeX reads a line break and its indent as one space */
export function fieldLineText(value: unknown): string {
	return typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ') : '';
}
