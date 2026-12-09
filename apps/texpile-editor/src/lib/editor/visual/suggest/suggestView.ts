// what the document's suggestions look like beyond their marks: whole blocks, breaks, the one in focus
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Node as PMNode } from 'prosemirror-model';
import { paintRange, rangeAttrs, rangeSpec } from '$lib/editor/visual/highlight/paintRange';
import { breakForm, signForm, suggestionTint, widgetHolder } from './suggestForms';
import { isSelfRendered } from '../diff/selfRendered';
import { suggestionMarkOf, suggestionOf } from './suggestSchema';
import { docHoldsSuggestions, holdsSuggestions, positionsBack, stripSuggestions, type StrippedDoc } from './suggestStrip';
import type { Mappable } from 'prosemirror-transform';
import { spansRedrawn } from './suggestSpansRedrawn';

/** one stretch of the document a suggestion covers */
export type SuggestionSpan = { id: string; from: number; to: number; kind: 'added' | 'removed' };

export type SuggestViewState = { ranges: SuggestionSpan[]; focused: string | null; deco: DecorationSet };
export type SuggestViewMeta = { type: 'focus'; id: string | null };

export const pmSuggestionsKey = new PluginKey<SuggestViewState>('texpile-suggestions');

export function focusPmSuggestionMeta(id: string | null): SuggestViewMeta {
	return { type: 'focus', id };
}

/** the suggestions' stretches in document order, joined where one runs on; only in the top-level blocks between `from`
 *  and `to` when given */
export function suggestionSpans(doc: PMNode, from = 0, to = doc.content.size): SuggestionSpan[] {
	const out: SuggestionSpan[] = [];
	function add(id: string, kind: SuggestionSpan['kind'], from: number, to: number) {
		const last = out[out.length - 1];
		if (last && last.id === id && last.kind === kind && last.to === from) last.to = to;
		else out.push({ id, kind, from, to });
	}
	doc.forEach((block, offset) => {
		if (offset + block.nodeSize <= from || offset >= to || !holdsSuggestions(block)) return;
		doc.nodesBetween(offset, offset + block.nodeSize, (node, pos) => {
			const s = suggestionOf(node);
			if (s?.removed || s?.added) {
				add((s.removed ?? s.added)!, s.removed ? 'removed' : 'added', pos, pos + node.nodeSize);
				return false;
			}
			if (s?.joined) add(s.joined, 'removed', pos + node.nodeSize - 1, pos + node.nodeSize - 1);
			if (s?.split) add(s.split, 'added', pos + node.nodeSize - 1, pos + node.nodeSize - 1);
			if (!node.isInline) return true;
			const m = suggestionMarkOf(node.marks);
			if (m) add(m.id, m.kind, pos, pos + node.nodeSize);
			return false;
		});
	});
	return out;
}

function widget(pos: number, side: number, canvas: ReturnType<typeof signForm>, key: string): Decoration {
	return Decoration.widget(pos, widgetHolder, { side, ignoreSelection: true, canvas, key });
}

// a run of whole blocks, one or several
function wholeBlocks(doc: PMNode, from: number, to: number): boolean {
	let pos = from;
	while (pos < to) {
		const node = doc.nodeAt(pos);
		if (!node?.isBlock) return false;
		pos += node.nodeSize;
	}
	return pos === to;
}

function build(doc: PMNode, ranges: SuggestionSpan[], focused: string | null): DecorationSet {
	return DecorationSet.create(doc, decorationsOf(doc, ranges, focused));
}

function decorationsOf(doc: PMNode, ranges: SuggestionSpan[], focused: string | null): Decoration[] {
	const decos: Decoration[] = [];
	for (const r of ranges) {
		const on = r.id === focused;
		const tint = suggestionTint(r.kind, on);
		const whole = wholeBlocks(doc, r.from, r.to);
		if (r.from === r.to) {
			decos.push(widget(r.from, 1, breakForm(r.kind, on), `brk-${r.id}-${r.kind}-${on}`));
			continue;
		}
		if (whole) {
			for (let pos = r.from; pos < r.to; pos += doc.nodeAt(pos)!.nodeSize)
				decos.push(
					...paintRange(doc, {
						from: pos,
						to: pos + doc.nodeAt(pos)!.nodeSize,
						tint,
						reach: 'text',
						whole: true,
						attrs: { 'data-comment': r.id }
					})
				);
			doc.nodesBetween(r.from, r.to, (n, pos) => {
				if (isSelfRendered(n)) {
					decos.push(widget(pos, -1, signForm(r.kind, true), `${r.kind}-sign-${pos}`));
					return false;
				}
				if (!n.isTextblock) return true;
				const listed = doc.resolve(pos).parent.type.name === 'list';
				decos.push(widget(pos + 1, -1, signForm(r.kind, false, listed), `${r.kind}-sign-${pos}-${listed}`));
				if (r.kind === 'removed' && n.content.size)
					decos.push(Decoration.inline(pos + 1, pos + n.nodeSize - 1, {}, { canvasLook: { look: { textDecoration: 'line-through' } } }));
				return false;
			});
			continue;
		}
		// a mark's look reaches words; a chip draws its own face, so it takes the tint by its box
		doc.nodesBetween(r.from, r.to, (n, pos) => {
			if (n.isText || !n.isInline) return !n.isText;
			if (pos < r.from || pos + n.nodeSize > r.to) return false;
			decos.push(
				...paintRange(doc, { from: pos, to: pos + n.nodeSize, tint, reach: 'text', whole: true, attrs: { 'data-comment': r.id } })
			);
			if (r.kind === 'removed')
				decos.push(Decoration.inline(pos, pos + n.nodeSize, {}, { canvasLook: { look: { textDecoration: 'line-through' } } }));
			return false;
		});
		if (on)
			decos.push(Decoration.inline(r.from, r.to, { ...rangeAttrs(tint, 'pm-suggest-focused'), 'data-comment': r.id }, rangeSpec(tint)));
	}
	return decos;
}

export function suggestionsView(): Plugin<SuggestViewState> {
	return new Plugin<SuggestViewState>({
		key: pmSuggestionsKey,
		state: {
			init: (_config, state: EditorState) => {
				const ranges = suggestionSpans(state.doc);
				return { ranges, focused: null, deco: build(state.doc, ranges, null) };
			},
			apply(tr, value) {
				const meta = tr.getMeta(pmSuggestionsKey) as SuggestViewMeta | undefined;
				const focused = meta?.type === 'focus' ? meta.id : value.focused;
				if (!tr.docChanged && focused === value.focused) return value;
				const redrawn = focused === value.focused ? spansRedrawn(tr, value.ranges) : null;
				if (redrawn) {
					const { ranges, fresh, from, to } = redrawn;
					const mapped = value.deco.map(tr.mapping, tr.doc);
					const stale = mapped.find(from, to).filter((d) => d.from >= from && d.to <= to);
					return { ranges, focused, deco: mapped.remove(stale).add(tr.doc, decorationsOf(tr.doc, fresh, focused)) };
				}
				const ranges = tr.docChanged ? suggestionSpans(tr.doc) : value.ranges;
				return { ranges, focused, deco: build(tr.doc, ranges, focused) };
			}
		},
		props: {
			decorations: (state) => pmSuggestionsKey.getState(state)?.deco ?? DecorationSet.empty
		}
	});
}

// prosemirror-view's own move of one decoration, which DecorationSet.map runs; mapping the whole set through the
// strip's inverse walked every step of a long paper
type MovableDecoration = { map(mapping: Mappable, offset: number, oldOffset: number): Decoration | null };

function onDoc(v: StrippedDoc, decorate: (doc: PMNode) => readonly Decoration[]): Decoration[] {
	const found = decorate(v.doc);
	const back = positionsBack(v);
	if (!back) return [...found];
	const out: Decoration[] = [];
	for (const d of found) {
		const moved = (d as unknown as MovableDecoration).map(back, 0, 0);
		if (moved) out.push(moved);
	}
	return out;
}

/** a plugin's decorations as each version has them: the new one's everywhere, the old one's on what the suggestions take out */
export function decorateVersions(doc: PMNode, decorate: (doc: PMNode) => readonly Decoration[]): DecorationSet {
	if (!docHoldsSuggestions(doc)) return DecorationSet.create(doc, [...decorate(doc)]);
	const now = stripSuggestions(doc, 'new');
	const was = stripSuggestions(doc, 'old');
	const kept = onDoc(now, decorate);
	const removed = new Map<number, PMNode>();
	doc.forEach((block, offset) => {
		if (!holdsSuggestions(block)) return;
		doc.nodesBetween(offset, offset + block.nodeSize, (node, pos) => {
			if (suggestionOf(node)?.removed) removed.set(pos, node);
		});
	});
	const old = onDoc(was, decorate).filter((d) => {
		const node = removed.get(d.from);
		return !!node && d.to === d.from + node.nodeSize;
	});
	return DecorationSet.create(doc, [...kept, ...old]);
}
