// How wide a page's fonts print each character. The text layer draws a stand-in font stretched to the line, so its
// characters sit a few pixels off the printed ones mid-line
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { getPdfJs } from '$lib/pdf-view';

/** thousandths of the font size, by font and character */
export type GlyphWidths = Map<string, Map<string, number>>;

type Glyph = { unicode?: string; width?: number };

export async function glyphWidths(page: PDFPageProxy): Promise<GlyphWidths> {
	const out: GlyphWidths = new Map();
	const pdfjs = await getPdfJs();
	if (!pdfjs) return out;
	const { fnArray, argsArray } = await page.getOperatorList();
	let widths = new Map<string, number>();
	fnArray.forEach((fn: number, i: number) => {
		if (fn === pdfjs.OPS.setFont) {
			const font = argsArray[i][0] as string;
			widths = out.get(font) ?? new Map();
			out.set(font, widths);
		} else if (fn === pdfjs.OPS.showText) {
			for (const g of argsArray[i][0] as (Glyph | number)[]) {
				if (typeof g === 'number' || !g?.unicode || !g.width) continue;
				widths.set(g.unicode, g.width);
				const plain = g.unicode.normalize('NFKC');
				if (!widths.has(plain)) widths.set(plain, g.width);
			}
		}
	});
	return out;
}

/** how far along its item each character starts, as shares of the item's width; one more for the end */
export function characterStops(str: string, size: number, width: number, widths: Map<string, number> | undefined): number[] {
	const known = [...str].map((char) => (/\s/.test(char) ? null : (widths?.get(char) ?? 500) * (size / 1000)));
	const printed = known.reduce<number>((sum, w) => sum + (w ?? 0), 0);
	const spaces = known.filter((w) => w === null).length;
	// what the letters leave is the spaces'; a line of letters alone is stretched to fit
	const space = spaces ? Math.max(0, width - printed) / spaces : 0;
	const total = printed + space * spaces || 1;
	const stops: number[] = [];
	let at = 0;
	[...str].forEach((char, i) => {
		for (let unit = 0; unit < char.length; unit++) stops.push(at / total);
		at += known[i] ?? space;
	});
	stops.push(1);
	return stops;
}
