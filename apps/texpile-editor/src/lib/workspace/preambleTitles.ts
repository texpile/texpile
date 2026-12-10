// the preamble's title commands, drawn as blocks of the visual document and written back in their own places
import type { Node } from 'prosemirror-model';
import { latexTreeOf } from '$lib/languages/latex/syntax/latexTrees';
import { sourceUnitsIn } from '$lib/languages/latex/parser/tree/walk/sourceUnits';
import { bodyOf } from '$lib/languages/latex/parser/tree/walk/stretch';
import { signatureIn, titleReadingIn } from '$lib/languages/latex/titleParts';
import type { PackageTable } from '$lib/languages/latex/parser/signatures/packageTable';
import { buildNode, textNode } from '$lib/languages/latex/parser/builders';
import { bytesSpan, noteBlockSpan, type Segment, type SourceMap } from '$lib/editor/visual/sourceSpans';

export type PreambleField = { from: number; to: number };

export function preambleFields(preamble: string, table: PackageTable): PreambleField[] {
	const units = sourceUnitsIn(preamble, bodyOf(latexTreeOf(preamble).topNode), (name) => signatureIn(table, name));
	return units.flatMap(({ call }) => (call && titleReadingIn(call, table) ? [{ from: call.from, to: call.to }] : []));
}

/** the bytes around the commands, one more than there are commands; a block's `preamble` attr names the place between two */
export function titleGapsOf(preamble: string, fields: readonly PreambleField[]): string[] {
	const gaps: string[] = [];
	let at = 0;
	for (const f of fields) {
		gaps.push(preamble.slice(at, f.from));
		at = f.to;
	}
	gaps.push(preamble.slice(at));
	return gaps;
}

/** `srcOffset` is where the body's own offsets start in the file */
export function titleBlocksOf(preamble: string, fields: readonly PreambleField[], srcOffset: number): Node[] {
	return fields.map((f, i) => {
		const text = preamble.slice(f.from, f.to);
		const span = { srcFrom: f.from - srcOffset, srcTo: f.to - srcOffset, size: 1 };
		return noteBlockSpan(buildNode('raw_latex', { preamble: i }, [textNode(text, null, bytesSpan(text.length, span.srcFrom))]), span);
	});
}

export function isPreambleTitle(node: Node): boolean {
	return node.type.name === 'raw_latex' && node.attrs.preamble != null;
}

export function holdsTitles(doc: Node): boolean {
	for (let i = 0; i < doc.childCount; i++) if (isPreambleTitle(doc.child(i))) return true;
	return false;
}

/** the title blocks stand above everything the body writes, the way the preamble comes before it */
export function titlesFirst(doc: Node): boolean {
	let body = false;
	for (let i = 0; i < doc.childCount; i++) {
		const child = doc.child(i);
		if (isPreambleTitle(child)) {
			if (body) return false;
		} else if (!child.isTextblock || child.content.size > 0) body = true;
	}
	return true;
}

type PlacedTitle = { node: Node; pos: number };

/** the document without its title blocks, and where its positions sit in the whole */
export type TitleSplit = { body: Node; titles: PlacedTitle[]; bodyStarts: number[]; docStarts: number[] };

export function splitTitles(doc: Node): TitleSplit {
	const titles: PlacedTitle[] = [];
	const kept: Node[] = [];
	const bodyStarts: number[] = [];
	const docStarts: number[] = [];
	let bodyAt = 0;
	doc.forEach((child, offset) => {
		if (isPreambleTitle(child)) {
			titles.push({ node: child, pos: offset });
			return;
		}
		kept.push(child);
		bodyStarts.push(bodyAt);
		docStarts.push(offset);
		bodyAt += child.nodeSize;
	});
	const body = titles.length ? doc.type.create(doc.attrs, kept, doc.marks) : doc;
	return { body, titles, bodyStarts, docStarts };
}

function lastAtOrBefore(starts: readonly number[], pos: number): number {
	let lo = 0;
	let hi = starts.length - 1;
	let found = -1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		if (starts[mid] <= pos) {
			found = mid;
			lo = mid + 1;
		} else hi = mid - 1;
	}
	return found;
}

function movePositions(map: SourceMap, from: readonly number[], to: readonly number[]): SourceMap {
	function at(pos: number, end: boolean): number {
		const i = lastAtOrBefore(from, end ? Math.max(0, pos - 1) : pos);
		return i < 0 ? pos : pos + to[i] - from[i];
	}
	function move(list: Segment[]): Segment[] {
		return list.map((s) => ({ ...s, pmFrom: at(s.pmFrom, false), pmTo: at(s.pmTo, true) }));
	}
	return { leaves: move(map.leaves), blocks: move(map.blocks), inner: move(map.inner ?? []) };
}

/** a map of the body as the whole document's: positions moved past the title blocks, their own runs added */
export function mapWithTitles(split: TitleSplit, body: SourceMap, written: WrittenTitles): SourceMap {
	if (!split.titles.length) return body;
	const moved = movePositions(body, split.bodyStarts, split.docStarts);
	function byPos(a: Segment, b: Segment): number {
		return a.pmFrom - b.pmFrom || a.pmTo - b.pmTo;
	}
	return {
		leaves: [...moved.leaves, ...written.leaves].sort(byPos),
		blocks: [...moved.blocks, ...written.blocks].sort(byPos),
		inner: moved.inner
	};
}

/** the whole document's map as the body's alone, for the parse's record of the body */
export function bodyMapOf(split: TitleSplit, map: SourceMap): SourceMap {
	if (!split.titles.length) return map;
	function inTitle(s: Segment): boolean {
		return split.titles.some((t) => s.pmFrom >= t.pos && s.pmTo <= t.pos + t.node.nodeSize);
	}
	const own = { leaves: map.leaves.filter((s) => !inTitle(s)), blocks: map.blocks.filter((s) => !inTitle(s)), inner: map.inner };
	return movePositions(own, split.docStarts, split.bodyStarts);
}

export type WrittenTitles = { preamble: string; leaves: Segment[]; blocks: Segment[] };

/** each block in the place it names, a place no block names written as nothing */
export function writeTitles(gaps: readonly string[], titles: readonly PlacedTitle[]): WrittenTitles {
	const last = gaps.length - 2;
	const leaves: Segment[] = [];
	const blocks: Segment[] = [];
	let out = '';
	let dropped = false;
	for (let i = 0; i <= last; i++) {
		out += dropped && gaps[i].startsWith('\n') ? gaps[i].slice(1) : gaps[i];
		let first = true;
		for (const { node, pos } of titles) {
			if (Math.min(Number(node.attrs.preamble), last) !== i) continue;
			if (!first) out += '\n';
			first = false;
			const text = node.textContent;
			blocks.push({ pmFrom: pos, pmTo: pos + node.nodeSize, srcFrom: out.length, srcTo: out.length + text.length, kind: 'sub' });
			if (text)
				leaves.push({ pmFrom: pos + 1, pmTo: pos + 1 + text.length, srcFrom: out.length, srcTo: out.length + text.length, kind: 'text' });
			out += text;
		}
		// a deleted command takes its line with it
		dropped = first && (out === '' || out.endsWith('\n'));
	}
	const tail = gaps[gaps.length - 1];
	out += dropped && tail.startsWith('\n') ? tail.slice(1) : tail;
	return { preamble: out, leaves, blocks };
}

/** where the body starts in a text written with these gaps: after the last gap, which ends at \begin{document} */
export function writtenPreambleLength(gaps: readonly string[], text: string): number {
	const tail = gaps[gaps.length - 1];
	const core = tail.startsWith('\n') ? tail.slice(1) : tail;
	let least = 0;
	for (const g of gaps) least += g.length;
	const at = text.indexOf(core, Math.max(0, least - gaps.length - tail.length));
	return at < 0 ? least : at + core.length;
}

/** gaps for a preamble edited around its title commands, the places still named by `named` in order; null when
 *  the edit added or removed a title command */
export function regapTitles(preamble: string, table: PackageTable, places: number, named: readonly number[]): string[] | null {
	const fields = preambleFields(preamble, table);
	if (fields.length !== named.length) return null;
	const ranges: PreambleField[] = [];
	let k = 0;
	let end = 0;
	for (let i = 0; i < places; i++) {
		const f = named[k] === i ? fields[k++] : { from: end, to: end };
		ranges.push(f);
		end = f.to;
	}
	return titleGapsOf(preamble, ranges);
}

type TitleMeta = { preamble: string; hadDocumentEnv: boolean; titleGaps?: string[]; table?: PackageTable };

/** the file's parts once `text` is written: the preamble its title blocks wrote */
export function metaWritten<M extends TitleMeta>(meta: M, text: string): M {
	if (!meta.titleGaps || !meta.hadDocumentEnv) return meta;
	const preamble = text.slice(0, writtenPreambleLength(meta.titleGaps, text));
	return preamble === meta.preamble ? meta : { ...meta, preamble };
}

/** the file's parts with the preamble edited outside its title commands; null when the edit added or removed one */
export function metaWithPreamble<M extends TitleMeta>(meta: M, preamble: string, doc: Node, table: PackageTable): M | null {
	if (!meta.titleGaps) return { ...meta, preamble };
	const named = [...new Set(splitTitles(doc).titles.map((t) => Number(t.node.attrs.preamble)))].sort((a, b) => a - b);
	const titleGaps = regapTitles(preamble, table, meta.titleGaps.length - 1, named);
	return titleGaps && { ...meta, preamble, titleGaps };
}

/** where the title block written in place `slot` is now, its new copy under a suggestion; -1 when none is */
export function titleBlockPos(doc: Node, slot: number): number {
	let at = -1;
	doc.forEach((child, pos) => {
		if (isPreambleTitle(child) && Number(child.attrs.preamble) === slot && !child.attrs.suggest?.removed) at = pos;
	});
	return at;
}

/** the place of top-level block `index` among the blocks the body's parse knows; null for a title block */
export function bodyIndexOf(doc: Node, index: number): number | null {
	if (isPreambleTitle(doc.child(index))) return null;
	let titles = 0;
	for (let i = 0; i < index; i++) if (isPreambleTitle(doc.child(i))) titles++;
	return index - titles;
}
