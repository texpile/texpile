// whose a stretch of the document is: words the suggestions put in, took out, or the file's own
import type { Node as PMNode, ResolvedPos, Slice } from 'prosemirror-model';
import { Fragment, Slice as PMSlice } from 'prosemirror-model';
import { ADDED, REMOVED, suggestionMarkOf, suggestionOf } from '../suggestSchema';
import { isSelfRendered } from '../../diff/selfRendered';

export type StretchKind = 'added' | 'removed' | 'live';

/** what a block's ancestors make of everything in it */
export function kindAround($pos: ResolvedPos): StretchKind {
	for (let d = $pos.depth; d > 0; d--) {
		const s = suggestionOf($pos.node(d));
		if (s?.removed) return 'removed';
		if (s?.added) return 'added';
	}
	return 'live';
}

/** an inline node's kind, its blocks' first */
export function inlineKind(node: PMNode, $pos: ResolvedPos): StretchKind {
	const around = kindAround($pos);
	if (around !== 'live') return around;
	return suggestionMarkOf(node.marks)?.kind ?? 'live';
}

/** the suggestion a run beside a place belongs to, when it is the reader's */
export function ownRunId(node: PMNode | null | undefined, mine: (id: string) => boolean, kinds: StretchKind[]): string | null {
	if (!node?.isInline) return null;
	const m = suggestionMarkOf(node.marks);
	return m && kinds.includes(m.kind) && mine(m.id) ? m.id : null;
}

/** what is pasted or typed holds no suggestion of its own: taken-out words are left out, added ones are plain */
export function plainSlice(slice: Slice): Slice {
	function clean(fragment: Fragment): Fragment {
		const out: PMNode[] = [];
		fragment.forEach((node) => {
			if (suggestionOf(node)?.removed) return;
			if (node.isInline && node.marks.some((m) => m.type.name === REMOVED)) return;
			let n = node;
			if (suggestionOf(n)) n = n.type.create({ ...n.attrs, suggest: null }, n.content, n.marks);
			if (n.isInline) n = n.mark(n.marks.filter((m) => m.type.name !== ADDED));
			else if (n.content.size) n = n.copy(clean(n.content));
			out.push(n);
		});
		return Fragment.fromArray(out);
	}
	return new PMSlice(clean(slice.content), slice.openStart, slice.openEnd);
}

/** the outermost node around a place that draws its own content (a formula, a code block), or null */
export function selfRenderedAt($pos: ResolvedPos): { pos: number; node: PMNode } | null {
	for (let d = 1; d <= $pos.depth; d++) {
		const node = $pos.node(d);
		if (!node.isLeaf && isSelfRendered(node)) return { pos: $pos.before(d), node };
	}
	return null;
}
