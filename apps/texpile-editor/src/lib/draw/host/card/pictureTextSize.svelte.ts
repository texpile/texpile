// a picture is drawn at the document's own size, and the editor sets body text larger than the paper does
import { box } from '$lib/runes/box.svelte';
import { codeOnly } from '$lib/languages/latex/texCode';
import { callsIn, rolesOf } from '$lib/languages/latex/knowledge/calls/commandCalls';

const CSS_PER_PT = 96 / 72;

/** the body text size of the open document, in pt */
export const documentTextPt = box(10);

/** the size option of the document's class, else the 10pt LaTeX classes start at */
export function classTextPt(preamble: string): number {
	const [documentClass] = callsIn(codeOnly(preamble), ['class']);
	const options = (documentClass?.args ?? []).filter((a) => rolesOf(a.arg).includes('options')).flatMap((a) => a.values);
	const sizes = options.flatMap((v) => v.value.split(',')).map((o) => /^\s*(\d+(?:\.\d+)?)pt\s*$/.exec(o)?.[1]);
	const size = sizes.find(Boolean);
	return size ? Number(size) : 10;
}

/** how much larger than on paper a picture shows, for its text to match the editor's text at `textPx` */
export function pictureScale(textPx: number): number {
	return textPx > 0 ? textPx / (documentTextPt.current * CSS_PER_PT) : 1;
}
