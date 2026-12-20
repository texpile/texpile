// Preferences › Editor › Visual Editor Math, read when a formula is entered
import type { Keybinding } from 'mathlive';
import { settings } from '$lib/settings';

const PLAIN_BAR: Keybinding = { key: '|', ifMode: 'math', command: ['insert', '|'] };

export function mathTypingPrefs(keybindings: readonly Keybinding[]): {
	smartFence: boolean;
	smartSuperscript: boolean;
	keybindings: readonly Keybinding[];
} {
	const prefs = settings.current;
	const brackets = prefs.mathCloseBrackets !== false;
	return {
		smartFence: brackets,
		smartSuperscript: prefs.mathSuperscriptExit === true,
		keybindings: brackets && prefs.mathCloseBars !== true ? [...keybindings, PLAIN_BAR] : keybindings
	};
}
