// the old and new versions of a document with suggestions as parses: their blocks written out as the bytes they came from
import type { Node as PMNode } from 'prosemirror-model';
import { originsOf, parseOf, type BlockOrigin, type ParseOrigins } from '../parseOrigins';
import type { Segment } from '../sourceSpans';

/** top-level children `first` to `last` of the editor's document, rebuilt from their old version `old` and the
 *  file's text `now` */
export type BuiltRegion = { first: number; last: number; old?: ParseOrigins; now?: RegionNow };
/** a region's text in the file parsed on its own, and the file's bytes before and after it */
export type RegionNow = { parse: ParseOrigins; pre: string | null; post: string | null };
type Kid = { node: PMNode; src: Segment | null };

/** a block's record, with the gap before it when that is known better */
type ComposedBlock = { origin: BlockOrigin; pre?: string | null } | PMNode;

/** one parse made of blocks other parses placed, in order: a document put together from pieces of
 *  several texts (the old version of a file with suggestions) written out as their bytes. A bare node
 *  is a block nothing placed. A record keeps the places of the text it was made from, as the records of the blocks
 *  inside it do */
function composeParse(blocks: ComposedBlock[], tail: string | null, from: number): ParseOrigins {
	const parse: ParseOrigins = { origins: [], tail, verbatim: true, from, defects: [] };
	blocks.forEach((b, index) => {
		if (!('origin' in b)) {
			parse.origins.push({ parse, index, node: b, pmFrom: 0, pmTo: b.nodeSize, leaves: [], pre: null, size: 1, member: 0 });
			return;
		}
		const o = b.origin;
		parse.origins.push({ ...o, parse, index, pre: b.pre !== undefined ? b.pre : o.pre });
	});
	return parse;
}

/** the old version's blocks in order: the file's own outside the regions, each region's old parse inside */
export function oldVersion(doc: PMNode, kids: readonly Kid[], regions: readonly BuiltRegion[]): ParseOrigins | null {
	const parse = parseOf(doc);
	if (!parse) return null;
	// a block the reader changed keeps the one it replaced, so it is written in that one's place among its construct
	const { origins, was } = originsOf(doc, parse);
	const blocks: ComposedBlock[] = [];
	let r = 0;
	for (let i = 0; i < kids.length; i++) {
		const region = regions[r];
		const old = region?.old;
		if (region && i === region.first && old) {
			const firstWritten = kids.slice(region.first, region.last + 1).findIndex((k) => k.src);
			const at = region.first + firstWritten;
			// a block already drawn with its suggestion is not the parse's own: its gap is the one it replaced
			const pre = firstWritten >= 0 ? ((origins[at] ?? was[at])?.pre ?? null) : null;
			old.origins.forEach((o, k) => blocks.push({ origin: o, ...(k === 0 ? { pre } : {}) }));
			i = region.last;
			r++;
			continue;
		}
		if (region && i === region.last) r++;
		const o = origins[i] ?? was[i];
		blocks.push(o ? { origin: o } : kids[i].node);
	}
	return composeParse(blocks, parse.tail, parse.from);
}

/** the new version's blocks in order: the file's own outside the regions, each region's parse of the file's text inside */
export function newVersion(doc: PMNode, kids: readonly Kid[], regions: readonly BuiltRegion[]): ParseOrigins | null {
	const parse = parseOf(doc);
	if (!parse) return null;
	// a block the reader changed keeps the one it replaced, so it is written in that one's place among its construct
	const { origins, was } = originsOf(doc, parse);
	const blocks: ComposedBlock[] = [];
	let r = 0;
	let post: string | null = null;
	let tail = parse.tail;
	for (let i = 0; i < kids.length; i++) {
		const region = regions[r];
		const now = region?.now;
		if (region && i === region.first && now) {
			// right after another region, the gap is that one's tail and the file's bytes it reaches, then this one's lead
			const lead = now.parse.origins[0]?.pre ?? null;
			const pre = post !== null && lead !== null ? post + lead : now.pre;
			now.parse.origins.forEach((o, k) => blocks.push({ origin: o, ...(k === 0 ? { pre } : {}) }));
			if (region.last === kids.length - 1) tail = now.post;
			i = region.last;
			r++;
			post = now.post;
			continue;
		}
		if (region && i === region.last) r++;
		const o = origins[i] ?? was[i];
		blocks.push(o ? { origin: o, ...(post !== null ? { pre: post } : {}) } : kids[i].node);
		post = null;
	}
	return composeParse(blocks, tail, parse.from);
}
