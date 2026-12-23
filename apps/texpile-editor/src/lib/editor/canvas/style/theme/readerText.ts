// the Font Configurator's fonts, size and line height for the visual editor, laid over the theme's own text tokens
import type { FontToken, LengthToken, TextToken } from './tokenList';

export type TextTokenValues = {
	readonly declared: Map<string, string>;
	readonly lengths: Map<LengthToken, number>;
	readonly fonts: Map<FontToken, string>;
	readonly texts: Map<TextToken, string>;
};

const LINE_HEIGHTS: readonly TextToken[] = ['--leading-relaxed', '--text-sm--line-height', '--text-xs--line-height'];

function setSizes({ lengths, texts }: TextTokenValues, read: (name: string) => string): number {
	const size = parseFloat(read('--editor-text-size')) || 0;
	const lineHeight = parseFloat(read('--editor-line-height')) || 0;
	const themeSize = lengths.get('--text-base')!;
	const themeLineHeight = Number(texts.get('--text-base--line-height'));
	if ((!size && !lineHeight) || !themeSize || !themeLineHeight) return 1;
	const scale = (size || themeSize) / themeSize;
	for (const [name, px] of lengths) if (name.startsWith('--text-')) lengths.set(name, px * scale);
	const fontPx = lengths.get('--text-base')!;
	// whole pixels, + 0.001 for float error, as app.css rounds its own
	const linePx = Math.round(fontPx * (lineHeight || themeLineHeight)) + 0.001;
	texts.set('--text-base--line-height', String(linePx / fontPx));
	if (lineHeight) for (const name of LINE_HEIGHTS) texts.set(name, String((Number(texts.get(name)) * lineHeight) / themeLineHeight));
	return scale;
}

function setFont({ declared, fonts }: TextTokenValues, name: FontToken, family: string): void {
	if (!family) return;
	declared.set(name, family);
	fonts.set(name, family);
}

/** writes the reader's choices into the values; returns how much larger the text is than the theme's */
export function applyReaderText(values: TextTokenValues, read: (name: string) => string): number {
	const text = read('--editor-text-font');
	setFont(values, '--typo-base--font-family', text);
	setFont(values, '--typo-heading--font-family', read('--editor-heading-font') || text);
	return setSizes(values, read);
}
