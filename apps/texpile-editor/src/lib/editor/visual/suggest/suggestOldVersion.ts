// the old and new versions of a document with suggestions as parses: their blocks written out as the bytes they came from
import type { Node as PMNode } from 'prosemirror-model';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import { originsOf, parseOf, type BlockOrigin, type ParseOrigins } from '../parseOrigins';
import type { Segment } from '../sourceSpans';

/** a region's old version as parsed on its own, from `from` in the file */
export type RegionOld = { parse: ParseOrigins; from: number };
/** top-level children `first` to `last` of the editor's document, rebuilt from their old version `old` and the
 *  file's text `now` */
export type BuiltRegion = { first: number; last: number; old?: RegionOld; now?: RegionNow };
/** a region's text in the file parsed on its own, and the file's bytes before and after it */
export type RegionNow = RegionOld & { pre: string | null; post: string | null };
type Kid = { node: PMNode; src: Segment | null };

/** a block's record moved `shift` bytes along, with the gap before it when that is known better */
type ComposedBlock = { origin: BlockOrigin; shift: number; pre?: string | null } | PMNode;

/** one parse made of blocks other parses placed, in order: a document put together from pieces of
 *  several texts (the old version of a file with suggestions) written out as their bytes. A bare node
 *  is a block nothing placed */
function composeParse(blocks: ComposedBlock[], tail: string | null, from: number): ParseOrigins {
	const parse: ParseOrigins = { origins: [], tail, verbatim: true, from, defects: [] };
	blocks.forEach((b, index) => {
		if (!('origin' in b)) {
			parse.origins.push({ parse, index, node: b, pmFrom: 0, pmTo: b.nodeSize, leaves: [], pre: null, size: 1, member: 0 });
			return;
		}
		const o = b.origin;
		const shifted = b.shift === 0 ? o.leaves : o.leaves.map((s) => ({ ...s, srcFrom: s.srcFrom + b.shift, srcTo: s.srcTo + b.shift }));
		parse.origins.push({
			...o,
			parse,
			index,
			leaves: shifted,
			...(o.srcFrom !== undefined ? { srcFrom: o.srcFrom + b.shift, srcTo: o.srcTo! + b.shift } : {}),
			pre: b.pre !== undefined ? b.pre : o.pre
		});
	});
	return parse;
}

/** the old version's blocks in order: the file's own outside the regions, each region's old parse inside */
export function oldVersion(
	doc: PMNode,
	kids: readonly Kid[],
	regions: readonly BuiltRegion[],
	marks: readonly SuggestionMark[]
): ParseOrigins | null {
	const parse = parseOf(doc);
	if (!parse) return null;
	// a block the reader changed keeps the one it replaced, so it is written in that one's place among its construct
	const { origins, was } = originsOf(doc, parse);
	// how far a place in the file moves in the old version: the old words put back before it
	function moved(at: number): number {
		return marks.reduce((sum, m) => (m.from < at ? sum + m.restore.length - (m.to - m.from) : sum), 0);
	}
	const blocks: ComposedBlock[] = [];
	let r = 0;
	for (let i = 0; i < kids.length; i++) {
		const region = regions[r];
		const old = region?.old;
		if (region && i === region.first && old) {
			const firstWritten = kids.slice(region.first, region.last + 1).findIndex((k) => k.src);
			const pre = firstWritten >= 0 ? (origins[region.first + firstWritten]?.pre ?? null) : null;
			old.parse.origins.forEach((o, k) => blocks.push({ origin: o, shift: old.from + moved(old.from), ...(k === 0 ? { pre } : {}) }));
			i = region.last;
			r++;
			continue;
		}
		if (region && i === region.last) r++;
		const o = origins[i] ?? was[i];
		blocks.push(o ? { origin: o, shift: o.srcFrom === undefined ? 0 : moved(o.srcFrom) } : kids[i].node);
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
			now.parse.origins.forEach((o, k) => blocks.push({ origin: o, shift: now.from, ...(k === 0 ? { pre } : {}) }));
			if (region.last === kids.length - 1) tail = now.post;
			i = region.last;
			r++;
			post = now.post;
			continue;
		}
		if (region && i === region.last) r++;
		const o = origins[i] ?? was[i];
		blocks.push(o ? { origin: o, shift: 0, ...(post !== null ? { pre: post } : {}) } : kids[i].node);
		post = null;
	}
	return composeParse(blocks, tail, parse.from);
}
