// the color \pagecolor gives the document's pages, as CSS; null: white paper
import { cssColor, cssModelColor } from './texColor';

const PAGE_COLOR = /\\pagecolor\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/;
const COMMENT = /(?<!\\)%.*/g;

export function texPageColor(source: string): string | null {
	const at = source.indexOf('\\pagecolor');
	if (at < 0) return null;
	const lineStart = source.lastIndexOf('\n', at) + 1;
	for (const line of source.slice(lineStart).split('\n')) {
		const match = PAGE_COLOR.exec(line.replace(COMMENT, ''));
		if (match) return match[1] ? cssModelColor(match[1].trim(), match[2].trim()) : cssColor(match[2].trim());
	}
	return null;
}
