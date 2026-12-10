// where a changed block's words came from in the file
import type { Node as PMNode } from 'prosemirror-model';
import { spansOf } from './sourceSpans';
import type { BlockOrigin, ParseOrigins } from './parseOrigins';

/** the body offset the first recorded leaf of `node` came from, or null when no leaf remembers one */
export function firstLeafOffset(node: PMNode): number | null {
	let found: number | null = null;
	node.descendants((n) => {
		if (found !== null) return false;
		const spans = spansOf(n);
		if (spans && spans.length > 0) found = spans[0].srcFrom;
		return found === null;
	});
	return found;
}

/** the parse's block whose bytes hold the file offset `at`, among those with index in [from, to) */
export function originHolding(parse: ParseOrigins, at: number, from: number, to: number): BlockOrigin | null {
	for (let k = Math.max(0, from); k < Math.min(to, parse.origins.length); k++) {
		const o = parse.origins[k];
		if (o.srcFrom !== undefined && o.srcTo !== undefined && at >= o.srcFrom && at < o.srcTo) return o;
	}
	return null;
}
