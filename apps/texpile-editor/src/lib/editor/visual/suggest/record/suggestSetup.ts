// the reader's edits in the visual editor, as recorded for this window
import type { Transaction, EditorState } from 'prosemirror-state';
import { isHistoryTransaction } from 'prosemirror-history';
import { activeSuggestions, editMode } from '$lib/comments/activeSuggestions.svelte';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { noteViewing } from '$lib/editor/viewingNote';
import { KEEP_AS_IS, recordTransaction, type RecordSetup } from './suggestRecord';
import { editsTakenOut } from './suggestCaret';
import { titlesFirst } from '$lib/workspace/preambleTitles';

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

function readersEdit(tr: Transaction): boolean {
	return tr.docChanged && !tr.getMeta(KEEP_AS_IS) && !tr.getMeta('collabRemotePatch');
}

/** the edit as recorded; one the document takes no edits for (Viewing, or only deleted words) is dropped whole */
export function recordVisualEdit(state: EditorState, tr: Transaction): Transaction {
	if (readersEdit(tr)) {
		if (collabHost.readOnly) {
			noteViewing();
			return state.tr;
		}
		if (isHistoryTransaction(tr)) return recordTransaction(state, tr, setup);
		// Louis 2026-12-10: a title block's place is the preamble's, so nothing moves it or comes above it
		if (editsTakenOut(tr) || (titlesFirst(state.doc) && !titlesFirst(tr.doc))) return state.tr;
	}
	return recordTransaction(state, tr, setup);
}
