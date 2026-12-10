// the editor's document from the file and its suggestions: the old and new versions of the blocks they touch parsed,
// and the changeset between them drawn in one document
import { Mark, type Node as PMNode, type Schema } from 'prosemirror-model';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import type { RegionParse, RegionParser, SourceMap } from '../sourceSpans';
import { stripSuggestions } from './suggestStrip';
import { adoptParse, parseOf, rememberParseMap, type ParseOrigins } from '../parseOrigins';
import { newVersion, oldVersion, type RegionNow, type RegionOld } from './suggestOldVersion';
import { attrsEqualExceptStamps, blockEq } from '../blockPatch';
import { changeOwner, clipToSpans, type OwnedSpan } from './changeset/suggestOwner';
import { mergeVersions, topBlockTexts } from './changeset/suggestMerge';
import { suggestionSpans } from './suggestView';
import { childrenOf, emptyLine, regionsOf, srcRange, type Child, type Region } from './suggestRegions';
import { inPreamble, titleReplacement } from './suggestTitles';
import { isPreambleTitle, splitTitles } from '$lib/workspace/preambleTitles';

export type SuggestionSource = {
	/** the file's text, which the marks are offsets of and the map describes */
	text: string;
	/** where the editor's document sits in the text */
	map: SourceMap;
	/** the stretch of the text the document is */
	body: { from: number; to: number };
	parse: RegionParser;
};

/** top-level nodes `from` to `to` of the editor's document become `nodes` */
export type BlockReplacement = { from: number; to: number; nodes: PMNode[] };

/** `old` and `now`: the old and new versions' blocks as their bytes, for writing them out; null with nothing to show */
export type BuiltSuggestions = {
	replacements: BlockReplacement[];
	hidden: Set<string>;
	old: ParseOrigins | null;
	now: ParseOrigins | null;
};

function topNodes(doc: PMNode): PMNode[] {
	const out: PMNode[] = [];
	doc.forEach((n) => out.push(n));
	return out;
}

function sameNodes(a: readonly PMNode[], b: readonly PMNode[]): boolean {
	return a.length === b.length && a.every((n, i) => blockEq(n, b[i]));
}

/** the same blocks but for a list's group stamp, which a parse gives afresh each time */
function regrouped(a: readonly PMNode[], b: readonly PMNode[]): boolean {
	return (
		a.length === b.length &&
		a.some((n, i) => !n.eq(b[i])) &&
		a.every((n, i) => n.eq(b[i]) || n.eq(n.type.create({ ...b[i].attrs, envKey: n.attrs.envKey }, b[i].content, b[i].marks)))
	);
}

function copiesDoc(nodes: readonly PMNode[]): PMNode {
	return kidsDoc(
		nodes[0].type.schema,
		nodes.map((n) => n.copy(n.content))
	);
}

function wordNodes(n: PMNode): PMNode[] {
	const out: PMNode[] = [];
	n.forEach((c) => {
		const last = out[out.length - 1];
		if (c.isText && last?.isText && last.sameMarkup(c)) out[out.length - 1] = c.type.schema.text(last.text! + c.text!, c.marks);
		else if (!(c.isText && !c.text!.trim())) out.push(c);
	});
	return out;
}

// the old version as drawn may lose a space at a break the suggestion took out, which nobody sees
function sameWords(a: PMNode, b: PMNode): boolean {
	const markup = a.type === b.type && Mark.sameSet(a.marks, b.marks) && attrsEqualExceptStamps(a.attrs, b.attrs);
	if (a.isText || b.isText) return a.isText && b.isText && a.text!.replace(/\s/g, '') === b.text!.replace(/\s/g, '') && markup;
	if (!markup) return false;
	const x = wordNodes(a);
	const y = wordNodes(b);
	return x.length === y.length && x.every((n, i) => sameWords(n, y[i]));
}

function sameWordsAll(a: readonly PMNode[], b: readonly PMNode[]): boolean {
	return a.length === b.length && a.every((n, i) => sameWords(n, b[i]));
}

/** the old blocks that differ, taken out, then the new ones, put in: the region shown whole */
function asBlocks(oldNodes: PMNode[], newNodes: PMNode[], id: string): PMNode[] {
	let head = 0;
	while (head < oldNodes.length && head < newNodes.length && blockEq(oldNodes[head], newNodes[head])) head++;
	let tail = 0;
	while (
		tail < oldNodes.length - head &&
		tail < newNodes.length - head &&
		blockEq(oldNodes[oldNodes.length - 1 - tail], newNodes[newNodes.length - 1 - tail])
	)
		tail++;
	const was = oldNodes
		.slice(head, oldNodes.length - tail)
		.map((n) => n.type.create({ ...n.attrs, suggest: { removed: id } }, n.content, n.marks));
	const now = newNodes
		.slice(head, newNodes.length - tail)
		.map((n) => n.type.create({ ...n.attrs, suggest: { added: id } }, n.content, n.marks));
	return [...newNodes.slice(0, head), ...was, ...now, ...newNodes.slice(newNodes.length - tail)];
}

function writtenOf(nodes: PMNode[]): PMNode[] {
	return nodes.filter((n) => !emptyLine(n));
}

/** `nodes` with the empty lines of `current` back where they stood among the blocks that write something */
function keepEmptyLines(current: PMNode[], nodes: PMNode[]): PMNode[] {
	if (!current.some(emptyLine)) return nodes;
	const built = nodes.filter((n) => !emptyLine(n));
	const out: PMNode[] = [];
	let k = 0;
	const lastWritten = current.findLastIndex((n) => !emptyLine(n));
	current.forEach((n, i) => {
		if (emptyLine(n)) out.push(n);
		else if (i === lastWritten) out.push(...built.slice(k));
		else if (k < built.length) out.push(built[k++]);
	});
	if (lastWritten < 0) out.unshift(...built);
	return out;
}

/** a region's text parsed on its own, with the file's bytes between it and the blocks written beside it */
function regionNowOf(
	kids: Child[],
	region: Region,
	range: { from: number; to: number },
	source: SuggestionSource,
	fresh: RegionParse
): RegionNow {
	const now = source.text.slice(range.from, range.to);
	const parse = rememberParseMap(fresh.doc, fresh.map, { text: now, from: 0, to: now.length });
	const before = kids.slice(0, region.first).findLast((k) => k.src)?.src?.srcTo ?? (region.first === 0 ? source.body.from : null);
	const after = region.last === kids.length - 1 ? source.body.to : kids[region.last + 1]?.src?.srcFrom;
	const lead = parse.origins[0]?.pre ?? null;
	return {
		parse,
		from: range.from,
		pre: before !== null && before <= range.from && lead !== null ? source.text.slice(before, range.from) + lead : null,
		post: after !== undefined && after >= range.to && parse.tail !== null ? parse.tail + source.text.slice(range.to, after) : null
	};
}

type RegionTexts = { range: { from: number; to: number }; marks: SuggestionMark[]; now: string; old: string; spans: OwnedSpan[] };

/** a region's stretch of the file, the suggestions drawn in it, and its text in both versions; null when it has no place
 *  in the file */
function regionTexts(kids: Child[], region: Region, source: SuggestionSource, hidden: Set<string>): RegionTexts | null {
	// a body that writes nothing (all of it taken out) is drawn whole
	const placed = srcRange(kids, region.first, region.last) ?? (kids.every((k) => !k.src) ? source.body : null);
	// a region that reaches an end of the document reaches that end of its text too
	const range = placed && {
		from: region.first === 0 ? Math.min(placed.from, source.body.from) : placed.from,
		to: region.last === kids.length - 1 ? Math.max(placed.to, source.body.to) : placed.to
	};
	// one outside the blocks (in the preamble) stays undrawn, the rest are drawn
	const sorted = [...region.marks]
		.sort((a, b) => a.from - b.from || a.to - b.to)
		.filter((m) => {
			if (range && m.from >= range.from && m.to <= range.to) return true;
			hidden.add(m.id);
			return false;
		});
	if (!range) return null;
	const { text } = source;
	let old = '';
	let at = range.from;
	const spans: OwnedSpan[] = [];
	const marks: SuggestionMark[] = [];
	for (const m of sorted) {
		if (m.from < at) {
			hidden.add(m.id);
			continue;
		}
		marks.push(m);
		old += text.slice(at, m.from);
		spans.push({ id: m.id, from: m.from - range.from, to: m.to - range.from, oldFrom: old.length, oldTo: old.length + m.restore.length });
		old += m.restore;
		at = m.to;
	}
	old += text.slice(at, range.to);
	return { range, marks, now: text.slice(range.from, range.to), old, spans };
}

/** the blocks a region is drawn as, given the file's text and the suggestions in it */
function regionNodes(
	kids: Child[],
	region: Region,
	source: SuggestionSource,
	hidden: Set<string>,
	underFirst: Set<string>
): { nodes: PMNode[]; old?: RegionOld; now?: RegionNow } {
	const current = kids.slice(region.first, region.last + 1).map((k) => k.node);
	const schema = current[0].type.schema;
	const own = topNodes(stripSuggestions(kidsDoc(schema, current)).doc);
	const texts = regionTexts(kids, region, source, hidden);
	if (!texts) return { nodes: own };
	const { range, marks, now, old, spans } = texts;
	const { parse } = source;
	const fresh = parse(now);
	const freshNodes = topNodes(fresh.doc);
	// the file says what the blocks are: an editor's own reading of them that differs gives way
	const plain = sameNodes(writtenOf(freshNodes), writtenOf(own)) ? own : freshNodes;
	// the bytes are placed on copies of the blocks kept, so the save finds them by the editor's own group stamp
	const placed = plain === own && regrouped(freshNodes, own) ? { doc: copiesDoc(own), map: fresh.map } : fresh;
	const regionNow = regionNowOf(kids, region, range, source, placed);
	if (marks.length === 0) return { nodes: plain, now: regionNow };
	const was = parse(old);
	const before = topNodes(was.doc);
	const regionOld = { parse: rememberParseMap(was.doc, was.map, { text: old, from: 0, to: old.length }), from: range.from };
	const sources = { old: topBlockTexts(was.doc, was.map, old), new: topBlockTexts(fresh.doc, fresh.map, now) };
	const oldDoc = kidsDoc(schema, writtenOf(before));
	const newDoc = kidsDoc(schema, writtenOf(plain));
	const clip = clipToSpans(spans, fresh.map, was.map, oldDoc, newDoc);
	const shown = mergeVersions(oldDoc, newDoc, changeOwner(spans, fresh.map, was.map), sources, clip);
	if (
		sameWordsAll(writtenOf(topNodes(stripSuggestions(shown, 'new').doc)), writtenOf(plain)) &&
		sameWordsAll(writtenOf(topNodes(stripSuggestions(shown, 'old').doc)), writtenOf(before))
	) {
		// one a neighbour's blocks took in is drawn under that one's card, and listed as not in this view
		const drawn = new Set(suggestionSpans(shown).map((x) => x.id));
		for (const m of marks) if (!drawn.has(m.id)) underFirst.add(m.id);
		return { nodes: topNodes(shown), old: regionOld, now: regionNow };
	}
	if (import.meta.env.DEV) console.warn('suggestions: a region is drawn whole', marks.map((m) => m.id).join(' '));
	for (const m of marks.slice(1)) underFirst.add(m.id);
	return { nodes: asBlocks(writtenOf(before), writtenOf(plain), marks[0].id), old: regionOld, now: regionNow };
}

// a mark whose words are no longer where the log says is not drawn; the title blocks draw the preamble's
function liveMarks(marks: SuggestionMark[], source: SuggestionSource, hidden: Set<string>): SuggestionMark[] {
	return marks.filter((m) => {
		if (inPreamble(m, source)) return false;
		const inBody = m.from >= source.body.from && m.to <= source.body.to;
		if (inBody && m.to >= m.from && source.text.slice(m.from, m.to) === m.anchor.quote) return true;
		hidden.add(m.id);
		return false;
	});
}

/** the stretches of text a build parses, so a parser elsewhere can read them first */
export function textsToParse(doc: PMNode, marks: SuggestionMark[], source: SuggestionSource): string[] {
	const hidden = new Set<string>();
	const kids = bodyChildren(childrenOf(doc, source.map));
	const out: string[] = [];
	for (const region of regionsOf(kids, liveMarks(marks, source, hidden), hidden)) {
		const t = regionTexts(kids, region, source, hidden);
		if (t) out.push(...(t.marks.length ? [t.now, t.old] : [t.now]));
	}
	return out;
}

function bodyChildren(kids: Child[]): Child[] {
	return kids.filter((k) => !isPreambleTitle(k.node));
}

// the old and new versions' parses are of the body: the title blocks write into the preamble
function bodyDocOf(doc: PMNode): PMNode {
	const { body } = splitTitles(doc);
	const parse = body !== doc ? parseOf(doc) : undefined;
	if (parse) adoptParse(body, parse);
	return body;
}

function kidsDoc(schema: Schema, nodes: PMNode[]): PMNode {
	return schema.topNodeType.create(null, nodes);
}

/** where the editor's document differs from the one the file and its suggestions make, and with what */
export function buildSuggestions(doc: PMNode, marks: SuggestionMark[], source: SuggestionSource): BuiltSuggestions {
	const steps = buildInSteps(doc, marks, source);
	for (;;) {
		const step = steps.next();
		if (step.done) return step.value;
	}
}

/** the same build, a region at a time: the caller can hand the thread back between regions */
export function* buildInSteps(doc: PMNode, marks: SuggestionMark[], source: SuggestionSource): Generator<void, BuiltSuggestions> {
	const hidden = new Set<string>();
	const replacements: BlockReplacement[] = [];
	const all = childrenOf(doc, source.map);
	const kids = bodyChildren(all);
	const titles = titleReplacement(all, marks, source, hidden);
	if (titles) replacements.push(titles);
	const live = liveMarks(marks, source, hidden);
	const regions = regionsOf(kids, live, hidden);
	const underFirst = new Set<string>();
	const built: { old?: RegionOld; now?: RegionNow }[] = [];
	for (const region of regions) {
		yield;
		const drawn = regionNodes(kids, region, source, hidden, underFirst);
		const nodes = keepEmptyLines(
			kids.slice(region.first, region.last + 1).map((k) => k.node),
			drawn.nodes
		);
		built.push(drawn);
		const current = kids.slice(region.first, region.last + 1).map((k) => k.node);
		// a block kept as it is keeps its parse's stamps: an item beside a rebuilt one has to name the same list
		let head = 0;
		while (head < current.length && head < nodes.length && current[head].eq(nodes[head])) head++;
		let tail = 0;
		while (
			tail < current.length - head &&
			tail < nodes.length - head &&
			current[current.length - 1 - tail].eq(nodes[nodes.length - 1 - tail])
		)
			tail++;
		if (head === current.length && head === nodes.length) continue;
		const firstKid = kids[region.first + head];
		const lastKid = kids[region.last - tail];
		const from = head < current.length ? firstKid.pos : kids[region.last].pos + kids[region.last].node.nodeSize;
		const to = head < current.length - tail ? lastKid.pos + lastKid.node.nodeSize : from;
		replacements.push({ from, to, nodes: nodes.slice(head, nodes.length - tail) });
	}
	const shown = live.filter((m) => !hidden.has(m.id));
	const body = bodyDocOf(doc);
	return {
		replacements,
		hidden: new Set([...hidden, ...underFirst]),
		old: shown.length
			? oldVersion(
					body,
					kids,
					regions.map((r, i) => ({ ...r, old: built[i].old })),
					shown
				)
			: null,
		now: replacements.length
			? newVersion(
					body,
					kids,
					regions.map((r, i) => ({ ...r, now: built[i].now }))
				)
			: null
	};
}
