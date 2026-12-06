// the reader's typing in Suggesting, drawn at once; see comments/typedSuggestion.ts
import type { Transaction } from 'prosemirror-state';
import { ReplaceStep } from 'prosemirror-transform';
import { isHistoryTransaction } from 'prosemirror-history';
import { editMode } from '$lib/comments/activeSuggestions.svelte';
import { drawTypedChange, typedSuggestionId } from '$lib/comments/typedSuggestion';
import { oldContent } from './pmSuggestionOldContent';
import { hasOldWords } from './pmSuggestionsState';
import type { PmSuggestionRange } from './pmSuggestionTypes';

export function withTyping(tr: Transaction, before: PmSuggestionRange[], mapped: PmSuggestionRange[]): PmSuggestionRange[] {
	if (editMode.current !== 'suggesting' || tr.steps.length !== 1 || tr.getMeta('addToHistory') === false) return mapped;
	if (tr.getMeta('uiEvent') || isHistoryTransaction(tr)) return mapped;
	const step = tr.steps[0];
	if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return mapped;
	const { from, to, slice } = step;
	const $from = tr.before.resolve(from);
	if (!$from.parent.isTextblock || !$from.sameParent(tr.before.resolve(to))) return mapped;
	let inserted = '';
	let inline = true;
	slice.content.forEach((node) => {
		inline &&= node.isInline;
		inserted += node.isText ? node.text : '￼';
	});
	if (!inline) return mapped;
	const runs = oldContent(tr.before, from, to).runs;
	const deleted = runs.map((run) => run.text).join('');
	const drawing = drawTypedChange(before, { from, to, inserted, deleted }, hasOldWords);
	if (!drawing) return mapped;
	if (drawing.kind === 'new')
		return [...mapped, { id: typedSuggestionId(), from, to: from + slice.size, restore: deleted, mine: true, old: runs, partial: false }];
	const { id } = before[drawing.index];
	const start = drawing.at === 'start';
	return mapped.map((r) =>
		r.id !== id
			? r
			: { ...r, old: start ? [...runs, ...r.old] : [...r.old, ...runs], restore: start ? deleted + r.restore : r.restore + deleted }
	);
}
