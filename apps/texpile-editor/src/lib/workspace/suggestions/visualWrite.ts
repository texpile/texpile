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
import { knownDocWriting, noteDocReader, noteKnownDoc, rebuildFromLog } from '$lib/editor/visual/suggest/suggestRebuild';
import { editorViewStore } from '$lib/stores/editorStore';
import { recordedSuggestions, withoutEmpty } from './comparedChange';
import { writtenPreambleLength } from '../preambleTitles';

type FileMeta = Pick<ParsedLatexFile, 'preamble' | 'postamble' | 'hadDocumentEnv' | 'table' | 'titleGaps'>;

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
	if (!wasRecorded(doc)) return false;
	let held: VisualSuggestions | undefined;
	function readHeld(): VisualSuggestions {
		const log = suggestionsLog.current;
		held ??= {
			...suggestionsWritten(doc, now, (d) => serializeAs(format, meta, d), log ? editSince(meta, log.text, now.text) : undefined),
			doc
		};
		return held;
	}
	noteDocReader(doc, readHeld);
	if (!recordsHere.current) return false;
	let taken = false;
	noteVisualRecord({
		after: now.text,
		read: () => {
			const read = readHeld();
			const log = suggestionsLog.current;
			if (taken || !log) return read;
			taken = true;
			const marks = marksAfterEdit(log.text, now.text, read);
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
	if (!meta.hadDocumentEnv) return { from: 0, to: text.length };
	const from = meta.titleGaps ? writtenPreambleLength(meta.titleGaps, text) : meta.preamble.length;
	return { from, to: text.length - meta.postamble.length };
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
	const read = recordedSuggestions({ text: before, placed }, text, recorded, '', editMode.current);
	if (!read) return null;
	const compared = withoutEmpty(placed, read);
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

/** after a change to the document the editor did not record (a parse patched in), the doc rebuilt from the file and
 *  its log when they still stand */
export function rebuildAfterEdit(doc: PMNode, before: string, now: WrittenFile & { meta: FileMeta; parse: RegionParser | null }): void {
	const view = editorViewStore.current;
	const marks = marksAfterEdit(before, now.text, null);
	if (marks && view && now.parse)
		rebuildFromLog(view, doc, marks, { text: now.text, map: now.map, body: bodyOf(now.meta, now.text), parse: now.parse });
}
