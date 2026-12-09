// the file as the editor's document writes it, the suggestions' new version, and the suggestions read off it
import type { Node as PMNode } from 'prosemirror-model';
import type { SourceMap } from '../sourceSpans';
import type { VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { suggestionsInDoc } from './record/suggestEntries';
import { docHoldsSuggestions, mapToEditor, strippedBlocks, stripSuggestions } from './suggestStrip';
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

export function suggestionsWritten(doc: PMNode, now: WrittenFile, write: FileWriter): VisualSuggestions {
	if (!docHoldsSuggestions(doc)) return { after: now.text, entries: [], ids: new Set() };
	const stripped = stripSuggestions(doc, 'old');
	const old = write(stripped.doc);
	return { after: now.text, ...suggestionsInDoc(doc, now, { text: old.text, map: mapToEditor(old.map, stripped) }) };
}
