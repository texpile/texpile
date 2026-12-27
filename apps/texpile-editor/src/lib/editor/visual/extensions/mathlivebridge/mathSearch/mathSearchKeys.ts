// the next snippet place key goes to the next empty slot, Tab otherwise opens math search, Ctrl+Space opens it as in the source editor, and either
// again closes it; an open search gets keys before MathLive, and before the source editor (sourceMathSearch.ts)
import type { HeadlessMathfield } from 'mathlive';
import { mathSearch, type MathSearchPlace } from './mathSearch.svelte';
import { placeholderAhead } from '$lib/editor/snippets/visual/mathliveSnippets';
import { isCommandKey } from '$lib/keybindings/editors/editorKeys';
import { isMac } from '$lib/platform';
import { deleteBy, moveBy, moveTo, selectAll } from './query/queryBox';

export const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph']);
// about as many rows as the panel shows
const PAGE = 8;

/** MathLive's own list, of LaTeX commands or of Typst names, which Tab takes from; there from the
 *  key that opens it, though it shows only a moment later */
function suggestionsShowing(): boolean {
	return document.getElementById('mathlive-suggestion-popover') !== null;
}

function plain(event: KeyboardEvent): boolean {
	return !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** Ctrl+Space, Control on macOS too, as codemirror's own key for suggestions */
export function isSearchKey(event: KeyboardEvent): boolean {
	return event.key === ' ' && event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
}

function isTab(event: KeyboardEvent): boolean {
	return event.key === 'Tab' && !event.shiftKey && plain(event);
}

function typingMath(field: HeadlessMathfield): boolean {
	return field.mode === 'math' && !field.readOnly && !suggestionsShowing();
}

/** kept from MathLive, which would go back a slot, and from the browser, which would leave the equation */
function isShiftTab(event: KeyboardEvent): boolean {
	return event.key === 'Tab' && event.shiftKey && plain(event);
}

/** Ctrl, or Option on macOS: a word at a time */
function isWordKey(event: KeyboardEvent): boolean {
	return isMac ? event.altKey : event.ctrlKey;
}

/** Ctrl, or Command on macOS */
function isModKey(event: KeyboardEvent): boolean {
	return isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
}

/** the keys of a one-line text box: caret, selection and clipboard */
function takeTextBoxKey(event: KeyboardEvent): boolean {
	const box = mathSearch.box;
	const extend = event.shiftKey;
	switch (event.key) {
		case 'ArrowLeft':
		case 'ArrowRight': {
			const step = event.key === 'ArrowLeft' ? -1 : 1;
			// Command+arrow on macOS goes to the end of the line
			if (isMac && event.metaKey) mathSearch.edit(moveTo(box, step < 0 ? 0 : box.text.length, extend));
			else mathSearch.edit(moveBy(box, step, isWordKey(event), extend));
			return true;
		}
		case 'Home':
			mathSearch.edit(moveTo(box, 0, extend));
			return true;
		case 'End':
			mathSearch.edit(moveTo(box, box.text.length, extend));
			return true;
		case 'Delete':
			mathSearch.edit(deleteBy(box, 1, isWordKey(event)));
			return true;
	}
	if (!isModKey(event) || event.altKey || event.shiftKey) return false;
	switch (event.key.toLowerCase()) {
		case 'a':
			mathSearch.edit(selectAll(box));
			return true;
		case 'c':
			mathSearch.copy();
			return true;
		case 'x':
			mathSearch.cut();
			return true;
		case 'v':
			void mathSearch.paste();
			return true;
	}
	return false;
}

/** whether the open search takes the key; any other key closes it and goes on to the equation */
export function takeSearchKey(event: KeyboardEvent): boolean {
	if (isSearchKey(event)) {
		mathSearch.close();
		return true;
	}
	switch (event.key) {
		case 'Escape':
		case 'Tab':
			mathSearch.close();
			return true;
		case 'ArrowDown':
			mathSearch.move(1);
			return true;
		case 'ArrowUp':
			mathSearch.move(-1);
			return true;
		case 'PageDown':
			mathSearch.move(PAGE);
			return true;
		case 'PageUp':
			mathSearch.move(-PAGE);
			return true;
		case 'Enter':
			mathSearch.pick();
			return true;
		case 'Backspace':
			if (!mathSearch.query) mathSearch.close();
			else mathSearch.edit(deleteBy(mathSearch.box, -1, isWordKey(event)));
			return true;
	}
	if (takeTextBoxKey(event)) return true;
	if (event.key.length === 1 && plain(event) && !event.isComposing) {
		mathSearch.type(event.key);
		return true;
	}
	mathSearch.close();
	return false;
}

/** a formula's key before MathLive's: true when the search took it, opened it or swallowed Shift+Tab */
export function mathSearchKey(
	event: KeyboardEvent,
	field: HeadlessMathfield,
	display: boolean,
	place: () => MathSearchPlace | null
): boolean {
	if (mathSearch.field === field) {
		// a modifier on its own is the start of a key, not one
		return !MODIFIERS.has(event.key) && takeSearchKey(event);
	}
	if (isCommandKey(event, 'editor.nextSnippetPlace') && typingMath(field) && placeholderAhead(field)) {
		field.executeCommand('moveToNextPlaceholder');
		return true;
	}
	if ((isTab(event) || isSearchKey(event)) && typingMath(field)) {
		mathSearch.open(field, field.syntax === 'typst' ? 'typst' : 'latex', display, place);
		return true;
	}
	return isShiftTab(event);
}
