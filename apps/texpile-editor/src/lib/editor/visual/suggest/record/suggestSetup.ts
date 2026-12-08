// the reader's edits in the visual editor, as recorded for this window
import type { Transaction, EditorState } from 'prosemirror-state';
import { activeSuggestions, editMode } from '$lib/comments/activeSuggestions.svelte';
import { recordTransaction, type RecordSetup } from './suggestRecord';

// suggestions this window started, before the log has them
const madeHere = new Set<string>();

const setup: RecordSetup = {
	mode: () => editMode.current,
	mine: (id) => madeHere.has(id) || activeSuggestions.current.some((m) => m.id === id && m.mine),
	newId: () => {
		const id = crypto.randomUUID();
		madeHere.add(id);
		return id;
	}
};

export function recordVisualEdit(state: EditorState, tr: Transaction): Transaction {
	return recordTransaction(state, tr, setup);
}
