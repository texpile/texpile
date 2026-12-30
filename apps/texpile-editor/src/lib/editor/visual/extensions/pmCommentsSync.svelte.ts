// The reactive half of pmComments, shared by every visual editor (latex, markdown, typst): keep
// the plugin's ranges in step with the thread list and the document, and the focused thread in
// step with the panel selection. One implementation, because the guards are the subtle part and
// three hand-copied versions of them would drift.
//
// Runs $effects, so it must be called during component init.
import type { EditorView } from 'prosemirror-view';
import { textOfMap, type RegionParser, type SourceMap } from '../sourceSpans';
import type { CommentRange } from './comments';
import { setPmComments, focusPmComment, placePmComments, setPmCommentPending, pmCommentsKey } from './pmComments';
import { drawnAlready, rebuildParsedFirst, sinceOwnEdit } from '../suggest/suggestRebuild';
import { activeSuggestions, suggestionsLog, suggestionVisibility, type SuggestionMark } from '$lib/comments/activeSuggestions.svelte';

const PLACE_MS = 150;
const TYPING_PAUSE_MS = 800;

export type PmCommentsSyncArgs = {
	/** the mounted view, or null until it exists */
	view: () => EditorView | null;
	/** the file's threads as ranges of its text, resolved by the controller */
	ranges: () => CommentRange[];
	/** the file's text, and where the document's runs sit in it */
	text: () => string;
	map: () => SourceMap;
	/** the stretch of the text the document is */
	body: () => { from: number; to: number };
	/** parses a stretch of the text as the file was parsed; null when this file has no parser */
	parse: () => RegionParser | null;
	/**
	 * Bumped by the caller when a re-parsed doc is SWAPPED onto the view (updateState rebuilds
	 * plugin state, dropping the old ranges). Typing must not bump it: ranges map through
	 * transactions, and looking them up mid-edit would read a map of text the editor is ahead of.
	 */
	epoch: () => number;
	/** bumped when a collaborator's change is patched in: marks that came with it were placed on the text before it */
	patched?: () => number;
	selected: () => string | null;
	/** the focused editor's: the suggestion marks are its file's, and so is what the panel says of them */
	live: () => boolean;
	/** the threads that could not be drawn in this view, for the panel's "not in this view" */
	onPlaced?: (lost: string[]) => void;
	/**
	 * A comment composer is open. The editor SETS its pending tint at the gesture (the pill or
	 * context menu know the exact selection); this only clears it when the composer closes -
	 * committed, cancelled, or abandoned by a file switch.
	 */
	pendingActive?: () => boolean;
};

export function syncPmComments(args: PmCommentsSyncArgs): void {
	// Re-place threads when the list changes or a swap lands. Between those the plugin maps its
	// ranges through every transaction, which is exact, so a thread already placed keeps that
	// range: only a new one, or one the controller resolved afresh, is looked up in the map. The
	// fingerprint guard matters because the ranges array usually arrives through an object literal
	// rebuilt on every parent render.
	let lastFp = '';
	let lastEpoch = -1;
	let lastById = new Map<string, string>();
	let lastRedrawn = 0;
	let rebuilt = $state(0);
	$effect(() => {
		const v = args.view();
		const ranges = args.ranges();
		const epoch = args.epoch();
		const redrawn = (args.patched?.() ?? 0) + rebuilt;
		if (!v) return;
		const byId = new Map(ranges.map((r) => [r.id, `${r.resolved ? 1 : 0}:${r.from}-${r.to}@${r.placed ?? 0}`]));
		const fp = [...byId].map(([id, k]) => `${id}:${k}`).join('|');
		const held = new Map((pmCommentsKey.getState(v.state)?.ranges ?? []).map((r) => [r.id, r]));
		// a block drawn afresh takes the thread's range with it
		function dropped(r: CommentRange) {
			const h = held.get(r.id);
			return !!h && h.from === h.to && r.to > r.from;
		}
		const again = redrawn !== lastRedrawn && ranges.some(dropped);
		lastRedrawn = redrawn;
		if (fp === lastFp && epoch === lastEpoch && !again) return;
		const swapped = epoch !== lastEpoch;
		lastFp = fp;
		lastEpoch = epoch;
		const before = lastById;
		lastById = byId;
		function keeps(r: CommentRange) {
			return !swapped && held.has(r.id) && !(again && dropped(r)) && before.get(r.id) === byId.get(r.id);
		}
		const placed = placePmComments(
			v.state.doc,
			ranges.filter((r) => !keeps(r)),
			args.map()
		);
		const kept = ranges.filter(keeps).map((r) => ({ ...held.get(r.id)!, resolved: r.resolved }));
		setPmComments(v, [...kept, ...placed.ranges]);
		if (swapped && placed.ranges.some((r) => !r.resolved)) holdForCommentColumn(v);
		args.onPlaced?.(placed.lost);
	});

	let lastMarks: SuggestionMark[] | null = null;
	let lastMarksEpoch = -1;
	let lastPatched = -1;
	let placedAt = 0;
	let later: ReturnType<typeof setTimeout> | null = null;
	let waiting = false;
	let retried = $state(0);
	function placeSuggestions(v: EditorView, marks: SuggestionMark[]) {
		if (later) clearTimeout(later);
		later = null;
		lastMarks = marks;
		placedAt = performance.now();
		const log = suggestionsLog.current;
		const text = args.text();
		const mapText = textOfMap(args.map());
		// marks of another text wait for the compare of this one, and a document behind the text for its patch
		waiting = (!!log && log.text !== text) || (mapText !== undefined && mapText !== text);
		if (waiting) return;
		const parse = args.parse();
		if (!parse) {
			suggestionVisibility.current = { hidden: new Set(marks.map((m) => m.id)) };
			return;
		}
		const source = { text, map: args.map(), body: args.body(), parse };
		// a build under the caret waits for typing to pause: the recorder elsewhere sends its record while the reader types
		const pause = TYPING_PAUSE_MS - sinceOwnEdit(v.state.doc);
		if (pause > 0 && !drawnAlready(v, log?.marks ?? marks, source)) {
			later = setTimeout(() => {
				later = null;
				if (!v.isDestroyed) placeSuggestions(v, marks);
			}, pause);
			return;
		}
		void rebuildParsedFirst(v, log?.marks ?? marks, source).then((hidden) => {
			if (hidden) {
				suggestionVisibility.current = { hidden };
				rebuilt++;
			} else if (lastMarks === marks) {
				// the document moved on while the file was read: placed again once it settles
				waiting = true;
				retried++;
			}
		});
	}
	$effect(() => {
		const v = args.view();
		if (!args.live()) return;
		const marks = activeSuggestions.current;
		const epoch = args.epoch();
		const patched = args.patched?.() ?? 0;
		// a placement that waited tries again once the text or the document moves
		void retried;
		const retry = waiting && (args.text(), args.map(), true);
		if (!v || (!retry && marks === lastMarks && epoch === lastMarksEpoch && patched === lastPatched)) return;
		const swapped = retry || epoch !== lastMarksEpoch || patched !== lastPatched;
		lastMarksEpoch = epoch;
		lastPatched = patched;
		const wait = placedAt + PLACE_MS - performance.now();
		if (swapped || wait <= 0) return placeSuggestions(v, marks);
		const doc = v.state.doc;
		if (later) clearTimeout(later);
		later = setTimeout(() => (v.state.doc === doc ? placeSuggestions(v, marks) : (later = null)), wait);
	});
	$effect(() => {
		if (!args.live()) return;
		return () => {
			if (later) clearTimeout(later);
			lastMarks = null;
			suggestionVisibility.current = { hidden: new Set() };
		};
	});

	$effect(() => {
		const v = args.view();
		const active = args.pendingActive?.() ?? false;
		if (!v || active) return;
		setPmCommentPending(v, null);
	});

	// Declared AFTER the placement effect on purpose: effects run in declaration order, so the ranges
	// are already in plugin state when this reveals one.
	let lastFocused: string | null | undefined;
	$effect(() => {
		const v = args.view();
		const id = args.selected();
		if (!v || id === lastFocused) return;
		lastFocused = id;
		focusPmComment(v, id);
	});
}

// the comment column opens from a frame's measure: the rows show from the frame after it, laid out beside the column
function holdForCommentColumn(v: EditorView): void {
	const { promise, resolve } = Promise.withResolvers<void>();
	const stop = v.canvas.onLayout(() => {
		stop();
		resolve();
	});
	v.canvas.holdWhilePlacing(promise);
}
