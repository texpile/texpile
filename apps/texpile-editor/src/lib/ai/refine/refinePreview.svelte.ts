// a Refine result in Editing mode: a suggestion the reader keeps or discards from a bar, without going to its card
import { box } from '$lib/runes/box.svelte';

export type RefinePreview = { id: string; by: string; keep(): void; discard(): void };

export const refinePreview = box<RefinePreview | null>(null);

/** Enter keeps and Esc discards while the caret is in the document; any other key typed there leaves the suggestion as it is */
export function previewKeyAction(e: KeyboardEvent, inDocument: boolean): 'keep' | 'discard' | 'leave' | null {
	if (!inDocument || e.isComposing || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return null;
	if (e.key === 'Escape') return 'discard';
	if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) return 'keep';
	return /^(Arrow|Page|Home|End)/.test(e.key) ? null : 'leave';
}
