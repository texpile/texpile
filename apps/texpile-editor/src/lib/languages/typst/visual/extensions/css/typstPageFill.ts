// the fill `#set page(..)` gives the document's pages, as CSS; null: white paper
import { namedArg, readTypstCall } from '../../core/reading/typstCall';
import { typstColorCss } from './typstColor';

const SET_PAGE = /#set\s+page\s*\(/g;

function closingParen(source: string, open: number): number {
	let depth = 0;
	let quoted = false;
	for (let i = open; i < source.length; i++) {
		const ch = source[i];
		if (quoted) {
			if (ch === '\\') i++;
			else if (ch === '"') quoted = false;
		} else if (ch === '"') quoted = true;
		else if (ch === '(') depth++;
		else if (ch === ')' && --depth === 0) return i;
	}
	return -1;
}

export function typstPageFill(source: string): string | null {
	for (const match of source.matchAll(SET_PAGE)) {
		const end = closingParen(source, match.index + match[0].length - 1);
		const call = end < 0 ? null : readTypstCall(source.slice(match.index, end + 1));
		const fill = call && namedArg(call, 'fill');
		if (fill) return typstColorCss(fill.node, call.source);
	}
	return null;
}
