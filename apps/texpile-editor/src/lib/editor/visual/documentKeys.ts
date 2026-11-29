// the keys every visual editor binds the same way, whatever its language
import type { Command } from 'prosemirror-state';
import { undoInputRule } from 'prosemirror-inputrules';
import { undoVisual, redoVisual } from './visualUndo';
import { selectAllScoped } from './selectAllScoped';
import { extendToDocEnd, extendToDocStart, holdAtDocEnd, holdAtDocStart, selectDocEnd, selectDocStart } from './selectDocBoundary';
import { lineEdgeKeys } from './lineEdgeArrows';

export const documentKeys: Record<string, Command> = {
	'Mod-z': undoVisual,
	'Mod-y': redoVisual,
	'Mod-Shift-z': redoVisual,
	Backspace: undoInputRule,
	'Mod-a': selectAllScoped,
	'Mod-Home': selectDocStart,
	ArrowUp: holdAtDocStart,
	ArrowLeft: holdAtDocStart,
	ArrowDown: holdAtDocEnd,
	ArrowRight: holdAtDocEnd,
	...lineEdgeKeys,
	'Mod-End': selectDocEnd,
	'Shift-Mod-Home': extendToDocStart,
	'Shift-Mod-End': extendToDocEnd
};
