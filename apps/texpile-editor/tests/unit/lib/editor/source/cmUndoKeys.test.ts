// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import * as Y from 'yjs';
import { yCollab } from 'y-codemirror.next';
import { fileHistoryChanges, fileHistoryKeymap } from '$lib/editor/source/cmUndoKeys';

it('leaves the caret where the undone typing was, though the text reads as a change further on', () => {
	const ydoc = new Y.Doc();
	const ytext = ydoc.getText('t');
	ytext.insert(0, 'The cat sat.');
	const um = new Y.UndoManager(ytext);
	const view = new EditorView({
		state: EditorState.create({ doc: ytext.toString(), extensions: [yCollab(ytext, null, { undoManager: um }), fileHistoryChanges] }),
		parent: document.body
	});
	view.dispatch({ changes: { from: 0, insert: 'Then ' }, selection: { anchor: 5 } });
	um.stopCapturing();
	fileHistoryKeymap[0].run!(view);
	expect(view.state.doc.toString()).toBe('The cat sat.');
	expect(view.state.selection.main.head).toBe(0);
	view.destroy();
});
