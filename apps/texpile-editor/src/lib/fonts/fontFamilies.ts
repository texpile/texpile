const GENERIC_FAMILIES = new Set([
	'system-ui',
	'ui-sans-serif',
	'ui-serif',
	'ui-monospace',
	'ui-rounded',
	'sans-serif',
	'serif',
	'monospace',
	'cursive',
	'fantasy',
	'inherit',
	'initial'
]);

function fontValue(family: string, fallback: string): string {
	return `"${family.replace(/["\\]/g, '')}", var(${fallback})`;
}

/** a chosen family, then the font it replaces, for a family no longer installed */
export function appFontValue(family: string): string {
	return fontValue(family, '--typo-base--font-family');
}

export function sourceFontValue(family: string): string {
	return fontValue(family, '--source-font-default');
}

/** the source font setting that follows the app font; no family is named so */
export const SAME_AS_APP = '@app';

/** '' in sourceFont is the caller's own default */
export function chosenSourceFont(s: { sourceFont: string; appFont: string }): string {
	if (s.sourceFont !== SAME_AS_APP) return sourceFontValue(s.sourceFont);
	return s.appFont ? appFontValue(s.appFont) : 'var(--typo-base--font-family)';
}

/** the first named family of a font-family list, or '' when the list starts with a system keyword */
export function themeFontName(fontFamily: string): string {
	const first =
		fontFamily
			.split(',')[0]
			?.trim()
			.replace(/^["']|["']$/g, '') ?? '';
	return GENERIC_FAMILIES.has(first.toLowerCase()) ? '' : first;
}
