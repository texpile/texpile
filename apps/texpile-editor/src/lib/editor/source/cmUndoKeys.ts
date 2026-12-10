import { EditorView as CMView } from '@codemirror/view';
import type { KeyBinding } from '@codemirror/view';
import { yUndoManagerKeymap } from 'y-codemirror.next';
import type { ChangeSet } from '@codemirror/state';
import { jumpRevealEffect } from './cmJumpReveal';

let stepped: ChangeSet | null = null;
let stepping = false;

/** the changes an undo or redo made, read off the editor rather than guessed from the text: "Then The" less "Then " reads as "n The" */
export const fileHistoryChanges = CMView.updateListener.of((u) => {
	if (stepping && u.docChanged) stepped = stepped ? stepped.compose(u.changes) : u.changes;
});

function stepFileHistory(key: KeyBinding) {
	return (view: CMView): boolean => {
		// the step reaches the file's history, which a read-only view (Viewing, a read-only project) has no say over
		if (view.state.readOnly) return true;
		stepped = null;
		stepping = true;
		try {
			key.run?.(view);
		} finally {
			stepping = false;
		}
		// set by the listener while the step ran, which the narrowing above cannot see
		const changes = stepped as ChangeSet | null;
		stepped = null;
		let to = -1;
		changes?.iterChangedRanges((_fromA, _toA, _fromB, toB) => (to = toB));
		if (to >= 0) view.dispatch({ selection: { anchor: to }, effects: jumpRevealEffect(view, to) });
		return true;
	};
}

export const fileHistoryKeymap: KeyBinding[] = [
	{ key: 'Mod-z', run: stepFileHistory(yUndoManagerKeymap[0]), preventDefault: true },
	{ key: 'Mod-y', mac: 'Mod-Shift-z', run: stepFileHistory(yUndoManagerKeymap[2]), preventDefault: true },
	{ key: 'Mod-Shift-z', run: stepFileHistory(yUndoManagerKeymap[2]), preventDefault: true }
];
