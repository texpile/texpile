// \input{drawing.tikz}: a drawing kept in a file of its own, which a comment names by the call that reads it
import { blankComments } from '$lib/languages/latex/texCode';
import type { Range } from '../match/places';

const CALL = /\\input\s*\{\s*([^{}]+\.tikz)\s*\}/gi;

export function isDrawingFile(file: string): boolean {
	return /\.tikz$/i.test(file);
}

/** the file a stretch of source names when it is that call alone */
export function drawingNamed(call: string): string | null {
	const [found] = call.matchAll(CALL);
	return found?.[0] === call ? found[1].replace(/^\.\//, '') : null;
}

export function callReading(text: string, file: string): Range | null {
	for (const call of blankComments(text).matchAll(CALL)) {
		const name = call[1].replace(/^\.\//, '');
		if (file === name || file.endsWith(`/${name}`)) return { from: call.index, to: call.index + call[0].length };
	}
	return null;
}
