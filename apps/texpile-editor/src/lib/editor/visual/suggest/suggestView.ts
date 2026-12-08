// what the document's suggestions look like beyond their marks: whole blocks, breaks, the one in focus
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Node as PMNode } from 'prosemirror-model';
import { paintRange, rangeAttrs, rangeSpec } from '$lib/editor/visual/highlight/paintRange';
import { breakForm, signForm, suggestionTint, widgetHolder } from './suggestForms';
import { isSelfRendered } from '../diff/selfRendered';
import { suggestionMarkOf, suggestionOf } from './suggestSchema';
import { docHoldsSuggestions, holdsSuggestions, stripSuggestions, type StrippedDoc } from './suggestStrip';

/** one stretch of the document a suggestion covers */
export type SuggestionSpan = { id: string; from: number; to: number; kind: 'added' | 'removed' };

export type SuggestViewState = { ranges: SuggestionSpan[]; focused: string | null; deco: DecorationSet };
export type SuggestViewMeta = { type: 'focus'; id: string | null };

export const pmSuggestionsKey = new PluginKey<SuggestViewState>('texpile-suggestions');

export function focusPmSuggestionMeta(id: string | null): SuggestViewMeta {
	return { type: 'focus', id };
}

/** the suggestions' stretches in document order, joined where one runs on */
export function suggestionSpans(doc: PMNode): SuggestionSpan[] {
	const out: SuggestionSpan[] = [];
	function add(id: string, kind: SuggestionSpan['kind'], from: number, to: number) {
		const last = out[out.length - 1];
		if (last && last.id === id && last.kind === kind && last.to === from) last.to = to;
		else out.push({ id, kind, from, to });
	}
	doc.forEach((block, offset) => {
		if (!holdsSuggestions(block)) return;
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
		if (on)
			decos.push(Decoration.inline(r.from, r.to, { ...rangeAttrs(tint, 'pm-suggest-focused'), 'data-comment': r.id }, rangeSpec(tint)));
	}
	return DecorationSet.create(doc, decos);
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
				const ranges = tr.docChanged ? suggestionSpans(tr.doc) : value.ranges;
				return { ranges, focused, deco: build(tr.doc, ranges, focused) };
			}
		},
		props: {
			decorations: (state) => pmSuggestionsKey.getState(state)?.deco ?? DecorationSet.empty
		}
	});
}

function onDoc(v: StrippedDoc, doc: PMNode, decorate: (doc: PMNode) => DecorationSet): Decoration[] {
	return (v.mapping ? decorate(v.doc).map(v.mapping.invert(), doc) : decorate(v.doc)).find();
}

/** a plugin's decorations as each version has them: the new one's everywhere, the old one's on what the suggestions take out */
export function decorateVersions(doc: PMNode, decorate: (doc: PMNode) => DecorationSet): DecorationSet {
	if (!docHoldsSuggestions(doc)) return decorate(doc);
	const now = stripSuggestions(doc, 'new');
	const was = stripSuggestions(doc, 'old');
	const kept = onDoc(now, doc, decorate);
	const old = onDoc(was, doc, decorate).filter((d) => {
		const node = doc.nodeAt(d.from);
		return !!node && d.to === d.from + node.nodeSize && !!suggestionOf(node)?.removed;
	});
	return DecorationSet.create(doc, [...kept, ...old]);
}
