// a `[text](#heading)` link: to the heading of this document whose GitHub anchor it names
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { flashNodeAt } from '$lib/editor/visual/extensions/flash-plugin';
import { jumpScrollShift } from '$lib/editor/jumpPlacement';

/** GitHub's anchor for a heading: lower case, punctuation dropped, each space a dash, a repeat numbered */
export function headingAnchors(doc: PMNode): Map<string, number> {
	const anchors = new Map<string, number>();
	const seen = new Map<string, number>();
	doc.descendants((node, pos) => {
		if (node.type.name !== 'heading') return true;
		const base = node.textContent
			.trim()
			.toLowerCase()
			.replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
			.replace(/\s/g, '-');
		const n = seen.get(base) ?? 0;
		seen.set(base, n + 1);
		anchors.set(n ? `${base}-${n}` : base, pos);
		return false;
	});
	return anchors;
}

export function jumpToHeadingLink(view: EditorView, href: string): boolean {
	if (!href.startsWith('#')) return false;
	let name = href.slice(1);
	try {
		name = decodeURIComponent(name);
	} catch {
		/* a literal % */
	}
	const pos = headingAnchors(view.state.doc).get(name.toLowerCase());
	if (pos === undefined) return false;
	const at = view.canvas.nodeClientRect(pos)?.rect;
	const pane = view.canvas.scroller.getBoundingClientRect();
	if (!at || jumpScrollShift(at, pane) !== null) view.canvas.revealPos(pos, 'center', 'smooth');
	flashNodeAt(view, pos);
	return true;
}
