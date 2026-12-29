// typing in Viewing says so once in a while, from either editor
import { toaster } from '$lib/modals/toaster-svelte';
import { viewing, viewOnly } from '$lib/comments/activeSuggestions.svelte';
import { m } from '$lib/paraglide/messages';

const QUIET_MS = 4000;
let last = 0;

export function noteViewing(): void {
	if (!viewing.current) return;
	const now = Date.now();
	if (now - last < QUIET_MS) return;
	last = now;
	toaster.info({ title: viewOnly.current ? m.suggest_mode_view_only_typed() : m.suggest_mode_viewing_typed() });
}

function changesText(event: KeyboardEvent): boolean {
	if (event.isComposing) return true;
	if (event.ctrlKey || event.metaKey) return event.key === 'v' || event.key === 'x';
	return event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete' || event.key === 'Enter';
}

function inEditor(target: EventTarget | null): boolean {
	return target instanceof Element && !!target.closest('.cm-editor, .ProseMirror, .drawn-chip-panel');
}

/** the note on a key that would type in either editor while Viewing is on */
export function watchViewingTyping(): () => void {
	function onKey(event: KeyboardEvent) {
		if (viewing.current && changesText(event) && inEditor(event.target)) noteViewing();
	}
	window.addEventListener('keydown', onKey, true);
	return () => window.removeEventListener('keydown', onKey, true);
}
