// the file as the editor's document writes it, the suggestions' new version, and the suggestions read off it
import type { Node as PMNode } from 'prosemirror-model';
import type { SourceMap } from '../sourceSpans';
import type { VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { suggestionsInDoc } from './record/suggestEntries';
import { docHoldsSuggestions, holdsSuggestions, mapToEditor, strippedBlocks, stripSuggestions } from './suggestStrip';
import { suggestionSpans } from './suggestView';
import { adoptParse, originsOf, parseOf } from '../parseOrigins';
import { versionOf } from './changeset/suggestNewVersion';

export type WrittenFile = { text: string; map: SourceMap };
export type FileWriter = (doc: PMNode, afresh?: ReadonlySet<PMNode>) => WrittenFile;

/** the new version written, its map in the editor's positions; a keystroke strips only the block it changed, and the
 *  map, which needs the whole document stripped, is made when something reads it */
export function writeNewVersion(doc: PMNode, afresh: ReadonlySet<PMNode> | undefined, write: FileWriter): WrittenFile {
	if (afresh || !docHoldsSuggestions(doc)) return writeStripped(doc, afresh, write);
	const { text } = write(versionOf(doc));
	let map: SourceMap | null = null;
	function whole(): SourceMap {
		return (map ??= writeStripped(doc, undefined, write).map);
	}
	return {
		text,
		map: {
			get leaves() {
				return whole().leaves;
			},
			get blocks() {
				return whole().blocks;
			},
			get inner() {
				return whole().inner;
			}
		}
	};
}

function writeStripped(doc: PMNode, afresh: ReadonlySet<PMNode> | undefined, write: FileWriter): WrittenFile {
	const stripped = stripSuggestions(doc);
	const out = write(stripped.doc, afresh && stripped.mapping ? strippedBlocks(doc, stripped, afresh) : afresh);
	return { text: out.text, map: mapToEditor(out.map, stripped) };
}

/** an earlier document and the stretch of `now` that differs from the file it wrote */
export type EditSince = { doc: PMNode; from: number; to: number; body: (written: string) => { from: number; to: number } };

/** the suggestions the document holds, read off its two versions; after `since`, off the blocks the edit reached */
export function suggestionsWritten(doc: PMNode, now: WrittenFile, write: FileWriter, since?: EditSince): VisualSuggestions {
	if (!docHoldsSuggestions(doc)) return { after: now.text, entries: [], ids: new Set() };
	const near = since ? suggestionsNear(doc, now.text, write, since) : null;
	if (near) return near;
	const stripped = stripSuggestions(doc, 'old');
	const old = write(stripped.doc);
	return { after: now.text, ...suggestionsInDoc(doc, now, { text: old.text, map: mapToEditor(old.map, stripped) }) };
}

// a long paper's read costs what the edit reached: the blocks between the nearest clean ones either side of it. Null
// when those blocks do not write the file's own bytes there
function suggestionsNear(doc: PMNode, text: string, write: FileWriter, since: EditSince): VisualSuggestions | null {
	const parse = parseOf(doc);
	const start = since.doc.content.findDiffStart(doc.content);
	const end = since.doc.content.findDiffEnd(doc.content);
	if (!parse || start == null || !end) return null;
	const spans = suggestionSpans(doc);
	const { origins } = originsOf(doc, parse);
	const starts: number[] = [];
	doc.forEach((_, offset) => starts.push(offset));
	const n = doc.childCount;
	function clean(i: number): boolean {
		const from = starts[i];
		const to = from + doc.child(i).nodeSize;
		const o = origins[i];
		return !holdsSuggestions(doc.child(i)) && !!o && o.member === 0 && o.size === 1 && !spans.some((s) => s.from <= to && s.to >= from);
	}
	let lo = Math.max(0, doc.childBefore(Math.min(start, end.b)).index - 1);
	let hi = Math.min(n - 1, doc.childAfter(Math.max(start, end.b)).index + 1);
	while (lo > 0 && !clean(lo)) lo--;
	while (hi < n - 1 && !clean(hi)) hi++;
	if (lo === 0 && hi === n - 1) return null;
	const part = doc.type.create(doc.attrs, doc.content.cut(starts[lo], starts[hi] + doc.child(hi).nodeSize), doc.marks);
	adoptParse(part, parse);
	const now = writeStripped(part, undefined, write);
	let { from, to } = since.body(now.text);
	while (from < to && /\s/.test(now.text[from])) from++;
	while (to > from && /\s/.test(now.text[to - 1])) to--;
	const piece = now.text.slice(from, to);
	const at = text.indexOf(piece, Math.max(0, since.to - piece.length));
	if (at < 0 || at > since.from || at + piece.length < since.to) return null;
	const stripped = stripSuggestions(part, 'old');
	const old = write(stripped.doc);
	const read = suggestionsInDoc(part, now, { text: old.text, map: mapToEditor(old.map, stripped) });
	return {
		after: text,
		entries: read.entries.map((e) => ({ ...e, from: e.from - from + at, to: e.to - from + at })),
		ids: new Set(spans.map((s) => s.id))
	};
}
