// what SuggestionsController is given, and what it keeps of an edit and an Accept
import type { CommentEvent, CommentThread } from '$lib/comments/log';
import type { CommentStore } from '$lib/comments/store.svelte';
import type { EditMode, PlacedSuggestion } from '$lib/comments/suggestCompare';
import type { TextSpan } from '$lib/comments/editGestures';

export type SourceEdit = { from: number; to: number; insert: string };

export type SuggestionsDeps = {
	store: CommentStore;
	activeFile: () => string | null;
	/** what the editor shows, behind `fileText` until the visual editor has taken in another person's words */
	activeText: () => string;
	fileText?: () => string;
	mode: () => EditMode;
	author: () => Promise<string>;
	commit: (...events: CommentEvent[]) => Promise<void>;
	applyEdit: (edit: SourceEdit) => Promise<boolean>;
	/** an Accept (`reject` null) or a Reject made in the open editor's document; false when it does not draw the suggestion */
	decideInEditor?: (id: string, reject: SourceEdit | null) => boolean;
	saveNow: () => void;
	compares: () => boolean;
	/** every window of a shared project records its own edits, so the log changes under this one */
	eachRecords?: () => boolean;
	rewraps: () => boolean;
	onLost?: (file: string, lost: Set<string>) => void;
	/** puts the Accept numbered `seq` into the open editor's undo history; see comments/decisionHistory.ts */
	markDecision?: (seq: number) => void;
};

/** an Accept the editors' undo can take back, and where the suggestion stood */
export type UndoableAccept = { file: string; thread: CommentThread; at?: PlacedSuggestion };

/** an edit recorded for someone other than the reader: `gestures` is where it landed, `opened` the suggestions it made or revised */
export type AgentEdit = { by: string; note: string; gestures: TextSpan[]; opened: string[]; recordedThere?: boolean };
