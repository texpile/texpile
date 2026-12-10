// the project's controls (Compile, Problems, comments, edit mode), set by the workspace; the docked preview's bar draws
// them, and with no such bar the title bar does. A bar out of room keeps Compile and leaves the rest to the title bar
import type { Snippet } from 'svelte';

/** `compile`: Compile and its menu; `rest`: everything after it */
export type DocumentControlsPart = 'all' | 'compile' | 'rest';

// `compact`: drawn in the title bar
export const documentControls = $state<{
	current: Snippet<[compact?: boolean, part?: DocumentControlsPart]> | null;
	previewBars: number;
	restBars: number;
}>({
	current: null,
	previewBars: 0,
	restBars: 0
});
