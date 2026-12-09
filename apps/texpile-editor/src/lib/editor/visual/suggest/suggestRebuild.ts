// the document is built from the file and its log when they change from outside; the editor's own edits write them
import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { SuggestionMark, VisualSuggestions } from '$lib/comments/activeSuggestions.svelte';
import { buildSuggestions, textsToParse, type SuggestionSource } from './suggestBuild';
import { KEEP_AS_IS } from './record/suggestRecord';
import { parseOf } from '../parseOrigins';
import { parseCarryKey } from '../parseCarry';
import { rememberOldVersion } from './suggestStrip';
import { caretAt, caretPlace } from './suggestCaretPlace';

export function marksOf(recorded: VisualSuggestions): SuggestionMark[] {
	const text = recorded.after;
	return recorded.entries.map((e) => ({
		...e,
		mine: true,
		anchor: { quote: text.slice(e.from, e.to), prefix: '', suffix: '', start: e.from, end: e.to }
	}));
}

// documents known to write a file and its log: one the editor recorded them from, or one a build made of them
const knownDocs = new WeakMap<PMNode, { text: string; marks: SuggestionMark[]; built: boolean }>();

/** the document a build from the file and its log made, before anything else changed it */
export function builtFromLog(doc: PMNode): boolean {
	return !!knownDocs.get(doc)?.built;
}

function knownAs(doc: PMNode, text: string, marks: SuggestionMark[]): { built: boolean } | null {
	const was = knownDocs.get(doc);
	const same =
		!!was &&
		was.text === text &&
		was.marks.length === marks.length &&
		was.marks.every((m, i) => m.id === marks[i].id && m.from === marks[i].from && m.to === marks[i].to && m.restore === marks[i].restore);
	return same ? was : null;
}

/** the editor's own edit made `doc`, which writes `text` and the log `marks` */
export function noteKnownDoc(doc: PMNode, text: string, marks: SuggestionMark[]): void {
	knownDocs.set(doc, { text, marks, built: false });
}

let lastHidden = new Set<string>();

/** builds the blocks that hold suggestions from the file and its log; the ids it could not draw */
export function rebuildNow(view: EditorView, marks: SuggestionMark[], source: SuggestionSource): Set<string> {
	const doc = view.state.doc;
	// the editor's own edit is never built again, as in Editing: the file and log were written from it
	if (knownAs(doc, source.text, marks)) return lastHidden;
	const built = buildSuggestions(doc, marks, source);
	lastHidden = built.hidden;
	const replacements = built.replacements;
	if (!replacements.length) {
		const own = parseOf(doc);
		if (own) rememberOldVersion(own, built.old);
		return built.hidden;
	}
	const parse = built.now ?? parseOf(doc);
	if (parse) rememberOldVersion(parse, built.old);
	const tr = view.state.tr;
	const head = view.state.selection.head;
	const around = replacements.find((r) => r.from <= head && head <= r.to);
	const place = around && caretPlace(doc, around.from, around.to, head);
	for (const r of [...replacements].sort((a, b) => b.from - a.from)) tr.replaceWith(r.from, r.to, r.nodes);
	if (around && place) {
		const from = tr.mapping.map(around.from, -1);
		const size = around.nodes.reduce((s, n) => s + n.nodeSize, 0);
		const at = caretAt(tr.doc, from, from + size, place);
		if (at >= 0) tr.setSelection(TextSelection.near(tr.doc.resolve(at)));
	}
	knownDocs.set(tr.doc, { text: source.text, marks, built: true });
	if (built.now) tr.setMeta(parseCarryKey, built.now);
	view.dispatch(tr.setMeta(KEEP_AS_IS, true).setMeta('addToHistory', false));
	return built.hidden;
}

// below this many characters to read, the build parses on the main thread: the worker's round trip costs more
const OFF_THREAD_FROM = 40_000;

/** rebuildNow, with the stretches it reads parsed off the main thread first where the parser can; null when the
 *  document moved on meanwhile */
export async function rebuildParsedFirst(view: EditorView, marks: SuggestionMark[], source: SuggestionSource): Promise<Set<string> | null> {
	const doc = view.state.doc;
	const many = source.parse.many;
	if (!many || knownAs(doc, source.text, marks)) return rebuildNow(view, marks, source);
	const texts = textsToParse(doc, marks, source);
	if (texts.reduce((n, t) => n + t.length, 0) < OFF_THREAD_FROM) return rebuildNow(view, marks, source);
	const parsed = await many(texts);
	if (view.isDestroyed || view.state.doc !== doc) return null;
	const ready = new Map(texts.map((t, i) => [t, parsed[i]]));
	// each parse is read once: the old and new versions of a region hold nodes of their own
	function parse(text: string) {
		const p = ready.get(text);
		ready.delete(text);
		return p ?? source.parse(text);
	}
	return rebuildNow(view, marks, { ...source, parse });
}

/** after any change to the document, what the file and its log make of the blocks the suggestions are in */
export function rebuildFromLog(view: EditorView, doc: PMNode, marks: SuggestionMark[], source: SuggestionSource, recorded: boolean): void {
	if (recorded) knownDocs.set(doc, { text: source.text, marks, built: false });
	queueMicrotask(() => {
		if (!view.isDestroyed && view.state.doc === doc) void rebuildParsedFirst(view, marks, source);
	});
}
