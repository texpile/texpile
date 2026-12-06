import type { Node as PMNode } from 'prosemirror-model';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import { sourceToPm, type SourceMap } from '../sourceSpans';
import type { PmSuggestionRange } from './pmSuggestionTypes';

/** a suggestion inside one code block's text, drawn there as text: what it took out struck where it stood, even when
 *  that held the block's own `\end` */
export function placeInCode(doc: PMNode, map: SourceMap, s: SuggestionMark): PmSuggestionRange | null {
	const from = sourceToPm(map.leaves, s.from, 1);
	const to = sourceToPm(map.leaves, s.to, -1);
	if (from === null || to === null || to < from) return null;
	const $from = doc.resolve(from);
	if ($from.parent.type.name !== 'code_block' || !$from.sameParent(doc.resolve(to))) return null;
	if (doc.textBetween(from, to) !== s.anchor.quote) return null;
	const old = s.restore ? [{ text: s.restore, marks: [] }] : [];
	return { id: s.id, from, to, restore: s.restore, mine: s.mine, old, partial: false };
}
