// VS Code's rules: defaults, then the user's entries; a "-command" entry removes defaults only, narrowed by its key
// (a prefix of the default's chords) and its when; the last entry whose when holds wins
import { chordId, sameChord, type KeyChord, type KeySequence } from '../keys/keyChord';
import { evaluateWhen, printWhen, type ContextReader, type WhenExpression } from '../when/whenExpression';

export type KeybindingSource = 'default' | 'user';

export type KeybindingItem = {
	command: string;
	/** null for a removal that names no key */
	keys: KeySequence | null;
	when: WhenExpression | null;
	args?: unknown;
	source: KeybindingSource;
	/** where it sits in its own list: the defaults, or the user's file */
	index: number;
	/** an app key an editor also uses: it runs only when no editor took the key */
	late?: boolean;
	/** a default the editor with the focus runs from its own keymap, never the window */
	editor?: boolean;
	/** the user's own entry carries a when clause, as apart from the terminal split added to it */
	userWhen?: boolean;
	/** on both halves of a terminal split: the user's entry as written */
	written?: KeybindingItem;
};

export type KeybindingTable = {
	/** after removals, in precedence order: the last wins */
	items: KeybindingItem[];
	byFirstChord: Map<string, KeybindingItem[]>;
	/** commands with a default key, removed or not */
	defaultBound: Set<string>;
};

export type ResolveResult = { kind: 'none' } | { kind: 'more' } | { kind: 'found'; item: KeybindingItem };

function whenText(when: WhenExpression | null): string {
	return when ? printWhen(when) : '';
}

function removes(removal: KeybindingItem, item: KeybindingItem): boolean {
	if (item.source !== 'default' || item.command !== removal.command.slice(1)) return false;
	if (removal.keys) {
		if (!item.keys || item.keys.length < removal.keys.length) return false;
		if (!removal.keys.every((chord, i) => sameChord(chord, item.keys![i]))) return false;
	}
	return !removal.when || whenText(removal.when) === whenText(item.when);
}

const TERMINAL_FOCUS: WhenExpression = { kind: 'has', key: 'terminalFocus' };

function also(when: WhenExpression | null, more: WhenExpression): WhenExpression {
	return when ? { kind: 'and', exprs: [when, more] } : more;
}

/** a user key as VS Code runs one: it wins over the editors' own keys, and in the terminal the command decides, so
 *  one whose default waits for the shell waits too (commandsToSkipShell). A command an editor runs stays the editor's */
function asUserKey(entry: KeybindingItem, defaults: KeybindingItem[]): KeybindingItem[] {
	if (entry.keys?.length !== 1) return [entry];
	const own = defaults.filter((d) => d.command === entry.command);
	if (own.some((d) => d.editor)) return [{ ...entry, editor: true }];
	if (!own.some((d) => d.late)) return [entry];
	return [
		{ ...entry, when: also(entry.when, { kind: 'not', expr: TERMINAL_FOCUS }), written: entry },
		{ ...entry, when: also(entry.when, TERMINAL_FOCUS), late: true, written: entry }
	];
}

export function buildKeybindingTable(defaults: KeybindingItem[], user: KeybindingItem[]): KeybindingTable {
	const removals = user.filter((u) => u.command.startsWith('-'));
	const kept = defaults.filter((d) => !removals.some((r) => removes(r, d)));
	const added = user
		.filter((u) => !u.command.startsWith('-') && u.command)
		.flatMap((u) => asUserKey(u, defaults).map((item) => (u.when ? { ...item, userWhen: true } : item)));
	const items = [...kept, ...added];
	const byFirstChord = new Map<string, KeybindingItem[]>();
	for (const item of items) {
		if (!item.keys?.length || item.when?.kind === 'false') continue;
		const id = chordId(item.keys[0]);
		const list = byFirstChord.get(id);
		if (list) list.push(item);
		else byFirstChord.set(id, [item]);
	}
	return { items, byFirstChord, defaultBound: new Set(defaults.filter((d) => d.keys).map((d) => d.command)) };
}

/** `canRun` is the command's own say: one that cannot run now leaves the key to the next entry */
export function resolveKeys(
	table: KeybindingTable,
	pressed: KeyChord[],
	read: ContextReader,
	canRun: (command: string) => boolean,
	late = false
): ResolveResult {
	const candidates = table.byFirstChord.get(chordId(pressed[0])) ?? [];
	for (let i = candidates.length - 1; i >= 0; i--) {
		const item = candidates[i];
		if (!!item.late !== late || item.editor) continue;
		const keys = item.keys!;
		if (keys.length < pressed.length || !pressed.every((chord, at) => sameChord(chord, keys[at]))) continue;
		if (item.when && !evaluateWhen(item.when, read)) continue;
		if (!canRun(item.command)) continue;
		return keys.length > pressed.length ? { kind: 'more' } : { kind: 'found', item };
	}
	return { kind: 'none' };
}

/** the key a label shows: the user's last entry for it, else the first default; with `read`, one that holds there */
export function keysOf(table: KeybindingTable, command: string, read?: ContextReader): KeySequence | null {
	function holds(item: KeybindingItem): boolean {
		return item.command === command && !!item.keys && (!read || !item.when || evaluateWhen(item.when, read));
	}
	for (let i = table.items.length - 1; i >= 0 && table.items[i].source === 'user'; i--)
		if (holds(table.items[i])) return table.items[i].keys;
	return table.items.find((item) => item.source === 'default' && holds(item))?.keys ?? null;
}

/** the key a native menu item takes as its accelerator; one the user limited with a when clause stays with the window,
 *  because an accelerator fires wherever the focus is */
export function menuKeysOf(table: KeybindingTable, command: string): KeySequence | null {
	for (let i = table.items.length - 1; i >= 0 && table.items[i].source === 'user'; i--) {
		const item = table.items[i];
		if (item.command === command && item.keys) return item.userWhen ? null : item.keys;
	}
	return keysOf(table, command);
}

/** every entry on these exact keys, for the define dialog's count and Show Same Keybindings */
export function itemsOnKeys(table: KeybindingTable, keys: KeySequence): KeybindingItem[] {
	const on = table.items.filter((item) => item.keys?.length === keys.length && item.keys.every((c, i) => sameChord(c, keys[i])));
	return [...new Set(on.map((item) => item.written ?? item))];
}
