// a document's own text colors on an editor page unlike its paper: lifted to a readable contrast, hue kept
import type { Rgba } from '../../contracts/styleTypes';
import { oklchOf, parseColor, srgbFromOklch } from '../resolve/colorValue';

export const INK_TOKEN_PREFIX = '--doc-ink-';
/** the document's own page color (\pagecolor, Typst's page fill), set on the view's root; unset: white */
export const DOCUMENT_PAGE_TOKEN = '--document-page';
const MIN_CONTRAST = 4.5;

function hexByte(channel: number): string {
	return Math.round(Math.min(1, Math.max(0, channel)) * 255)
		.toString(16)
		.padStart(2, '0');
}

/** a document text color as views write it: the canvas swaps in the lifted color, the DOM keeps the one written */
export function documentInk(css: string): string {
	const color = parseColor(css);
	if (!color || color.a === 0) return css;
	return `var(${INK_TOKEN_PREFIX}${[color.r, color.g, color.b, color.a].map(hexByte).join('')}, ${css})`;
}

export function inkOfToken(name: string): Rgba | null {
	const hex = name.slice(INK_TOKEN_PREFIX.length);
	if (!/^[0-9a-f]{8}$/.test(hex)) return null;
	const [r, g, b, a] = [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
	return { r, g, b, a };
}

function luminance({ r, g, b }: Rgba): number {
	const [lr, lg, lb] = [r, g, b].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function contrastOf(one: Rgba, two: Rgba): number {
	const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a);
	return (light + 0.05) / (dark + 0.05);
}

/** in gamut at this lightness: the most of the color's chroma sRGB holds */
function inGamut(l: number, chroma: number, hue: number, alpha: number): Rgba {
	let low = 0;
	let high = chroma;
	for (let i = 0; i < 20; i++) {
		const mid = (low + high) / 2;
		if (srgbFromOklch([l, mid, hue]).every((c) => c >= -1e-4 && c <= 1 + 1e-4)) low = mid;
		else high = mid;
	}
	const [r, g, b] = srgbFromOklch([l, low, hue]).map((c) => Math.min(1, Math.max(0, c)));
	return { r, g, b, a: alpha };
}

/** the color with its oklch lightness moved away from the page just far enough for MIN_CONTRAST */
export function liftedInk(color: Rgba, page: Rgba): Rgba {
	if (contrastOf(color, page) >= MIN_CONTRAST) return color;
	const [l, chroma, hue] = oklchOf(color);
	const towardLight = contrastOf({ r: 1, g: 1, b: 1, a: 1 }, page) >= contrastOf({ r: 0, g: 0, b: 0, a: 1 }, page);
	let near = l;
	let far = towardLight ? 1 : 0;
	for (let i = 0; i < 24; i++) {
		const mid = (near + far) / 2;
		if (contrastOf(inGamut(mid, chroma, hue, 1), page) >= MIN_CONTRAST) far = mid;
		else near = mid;
	}
	return inGamut(far, chroma, hue, color.a);
}

/** a page counts as the document's when they differ by less than a shade */
export function samePage(one: Rgba, two: Rgba): boolean {
	return Math.max(Math.abs(one.r - two.r), Math.abs(one.g - two.g), Math.abs(one.b - two.b)) < 0.02;
}

/** `css`: the document's page color; null: white paper */
export function showDocumentPage(root: HTMLElement, css: string | null): void {
	if (css) root.style.setProperty(DOCUMENT_PAGE_TOKEN, css);
	else root.style.removeProperty(DOCUMENT_PAGE_TOKEN);
}

/** on an element whose background is a document's own fill (a colored cell): text in it keeps the document's colors */
export const DOCUMENT_FILL_ATTR = 'data-document-fill';

/** the text color a document fill prints when its text names none: black, or white on a fill too dark for it */
export function textOnFill(css: string): string {
	const fill = parseColor(css);
	if (!fill) return 'black';
	return contrastOf({ r: 0, g: 0, b: 0, a: 1 }, fill) >= contrastOf({ r: 1, g: 1, b: 1, a: 1 }, fill) ? 'black' : 'white';
}
