import type { Node as PMNode } from 'prosemirror-model';
import { serializeLatexFileDetailed, type ParsedLatexFile } from '$lib/workspace/latexRoundtrip';
import { serializeMarkdownFileDetailed } from '$lib/languages/markdown/visual/roundtrip';
import { serializeTypstFileDetailed } from '$lib/languages/typst/visual/roundtrip';
import { suggestionsWritten, writeNewVersion, type EditSince, type WrittenFile } from '$lib/editor/visual/suggest/suggestWrite';
import { commonEnds } from '$lib/comments/suggestHunks';
import { mapToEditor, stripSuggestions } from '$lib/editor/visual/suggest/suggestStrip';
import type { RegionParser, SourceMap } from '$lib/editor/visual/sourceSpans';
import { wasRecorded } from '$lib/editor/visual/suggest/record/suggestRecord';
import {
	editMode,
	noteVisualRecord,
	suggestionsLog,
	type SuggestionMark,
	type VisualSuggestions,
	recordsHere
} from '$lib/comments/activeSuggestions.svelte';
import { builtFromLog, knownDocWriting, noteKnownDoc, rebuildFromLog } from '$lib/editor/visual/suggest/suggestRebuild';
import { editorViewStore } from '$lib/stores/editorStore';
import { recordedSuggestions } from './comparedChange';

type FileMeta = Pick<ParsedLatexFile, 'preamble' | 'postamble' | 'hadDocumentEnv' | 'table'>;

function serializeAs(format: 'tex' | 'md' | 'typ', meta: FileMeta, doc: PMNode, afresh?: ReadonlySet<PMNode>): WrittenFile {
	if (format === 'md') return serializeMarkdownFileDetailed(meta, doc, afresh);
	if (format === 'typ') return serializeTypstFileDetailed(meta, doc, afresh);
	return serializeLatexFileDetailed(meta, doc, afresh);
}

/** the file the visual doc writes: its new version, the map in the editor's positions */
export function writeVisualFile(format: 'tex' | 'md' | 'typ', meta: FileMeta, doc: PMNode, afresh?: ReadonlySet<PMNode>): WrittenFile {
	return writeNewVersion(doc, afresh, (d, whole) => serializeAs(format, meta, d, whole));
}

/** after a recorded Suggesting edit, the suggestions the controller takes instead of a text compare, read off the
 *  document when it takes them; false when the edit is not the reader's own */
export function noteRecordedSuggestions(format: 'tex' | 'md' | 'typ', meta: FileMeta, doc: PMNode, now: WrittenFile): boolean {
	if (!recordsHere.current || !wasRecorded(doc)) return false;
	let read: VisualSuggestions | undefined;
	noteVisualRecord({
		after: now.text,
		read: () => {
			if (read) return read;
			const log = suggestionsLog.current;
			read = suggestionsWritten(doc, now, (d) => serializeAs(format, meta, d), log ? editSince(meta, log.text, now.text) : undefined);
			const marks = log ? marksAfterEdit(log.text, now.text, read) : null;
			if (marks) noteKnownDoc(doc, now.text, marks);
			return read;
		}
	});
	return true;
}

function editSince(meta: FileMeta, before: string, text: string): EditSince | undefined {
	const doc = knownDocWriting(before);
	if (!doc) return undefined;
	const { start, end } = commonEnds(before, text);
	return { doc, from: start, to: text.length - end, body: (written) => bodyOf(meta, written) };
}

/** the doc the save check reads back, and its maps taken to the editor's positions */
export function newVersionOf(doc: PMNode): { doc: PMNode; toEditor: (map: SourceMap) => SourceMap } {
	const stripped = stripSuggestions(doc);
	return { doc: stripped.doc, toEditor: (map) => mapToEditor(map, stripped) };
}

/** the stretch of the file the editor's document is */
export function bodyOf(meta: FileMeta, text: string): { from: number; to: number } {
	return meta.hadDocumentEnv ? { from: meta.preamble.length, to: text.length - meta.postamble.length } : { from: 0, to: text.length };
}

/**
 * the suggestions the document is built from after a change to it: the editor's own record when it leaves the log as
 * the controller will take it, the log shown when the text stayed, and none when the text compare has to decide
 */
export function marksAfterEdit(before: string, text: string, recorded: VisualSuggestions | null): SuggestionMark[] | null {
	const log = suggestionsLog.current;
	if (!recorded) return log?.text === text ? log.marks : null;
	if (log?.text !== before) return null;
	const placed = log.marks.map((m) => ({ ...m, author: '' }));
	const compared = recordedSuggestions({ text: before, placed }, text, recorded, '', editMode.current);
	if (!compared) return null;
	const was = new Map(log.marks.map((m) => [m.id, m]));
	const marks = compared.placed.map(({ id, from, to, restore }) => {
		const kept = was.get(id);
		const anchor =
			kept?.from === from && kept.to === to ? kept.anchor : { quote: text.slice(from, to), prefix: '', suffix: '', start: from, end: to };
		return { id, from, to, restore, mine: kept?.mine ?? true, anchor };
	});
	suggestionsLog.current = { text, marks };
	return marks;
}

const rereadFor = new WeakMap<object, string>();

/** a doc built from the file and its log that writes other bytes: the file stands and is read afresh, once for a text */
export function misreadBuild(owner: object, doc: PMNode, before: string, text: string, reread: () => void): boolean {
	if (!builtFromLog(doc) || text === before) return false;
	if (rereadFor.get(owner) !== before) {
		rereadFor.set(owner, before);
		reread();
	} else if (import.meta.env.DEV) console.error('suggestions: building from the file and its log changed the file');
	return true;
}

/** after a visual edit, the doc rebuilt from the file and its log when it reads differently */
export function rebuildAfterEdit(
	doc: PMNode,
	before: string,
	now: WrittenFile & { meta: FileMeta; parse: RegionParser | null },
	recorded: VisualSuggestions | null
): void {
	const view = editorViewStore.current;
	const marks = marksAfterEdit(before, now.text, recorded);
	if (marks && view && now.parse)
		rebuildFromLog(view, doc, marks, { text: now.text, map: now.map, body: bodyOf(now.meta, now.text), parse: now.parse }, !!recorded);
}
