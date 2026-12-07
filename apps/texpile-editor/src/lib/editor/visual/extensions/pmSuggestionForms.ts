// the canvas forms of a suggestion's widgets (9.4): old words struck in the line, a break as a bar, gone blocks in a block of their own
import { Fragment, type Node as PMNode, type Schema } from 'prosemirror-model';
import type { CanvasWidget, FaceBuildContext, FaceElement, StyleLook } from '$lib/editor/canvas';
import { setLook } from '$lib/editor/canvas';
import { isSelfRendered } from '../diff/selfRendered';
import type { OldRun } from './pmSuggestionTypes';

const SUGGESTION_TINTS = {
	new: ['var(--diff-insert-tint)', 18, 34],
	old: ['var(--diff-delete-tint)', 16, 30]
} as const;

/** a suggestion's colour at two strengths, so a focused one stands out of its neighbours */
export function suggestionTint(kind: keyof typeof SUGGESTION_TINTS, focused: boolean): string {
	const [color, plain, strong] = SUGGESTION_TINTS[kind];
	return `color-mix(in srgb, ${color} ${focused ? strong : plain}%, transparent)`;
}

// prosemirror-view's widget API wants an element; the canvas lays the widget out from its form
export function widgetHolder(): HTMLElement {
	return document.createElement('span');
}

export const LINE_END: CanvasWidget = { kind: 'lineEnd' };

const BREAK_LOOK: StyleLook = {
	display: 'inline-block',
	width: '2px',
	height: '1.05em',
	verticalAlign: 'text-bottom',
	borderRadius: '1px',
	marginLeft: '0.12em',
	marginRight: '0.12em'
};
const BREAK_COLORS = { added: 'var(--diff-insert-tint)', removed: 'var(--diff-delete-tint)' };

function runsOf(schema: Schema, runs: readonly OldRun[]): Fragment {
	return Fragment.from(runs.filter((run) => run.node || run.text).map((run) => run.node ?? schema.text(run.text, run.marks)));
}

function oldWordsForm(schema: Schema, runs: readonly OldRun[], id: string, focused: boolean): CanvasWidget {
	return { kind: 'struck', runs: runsOf(schema, runs), look: 'oldWords', id, tint: suggestionTint('old', focused) };
}

const OLD_NODE_LOOK: StyleLook = {
	display: 'inline-block',
	position: 'relative',
	userSelect: 'none',
	borderRadius: 'calc(var(--radius-base) * 0.5)'
};
const STRIKE_LOOK: StyleLook = { position: 'absolute', left: '0', right: '0', top: '50%', height: '1px', backgroundColor: 'currentColor' };

function drawnOrNull(ctx: FaceBuildContext, node: PMNode): FaceElement | null {
	try {
		return ctx.drawNodes?.(Fragment.from(node)) ?? null;
	} catch {
		return null;
	}
}

/** a formula or chip among old words, drawn as the document draws it */
function oldNodeForm(node: PMNode, id: string, focused: boolean): CanvasWidget {
	return {
		kind: 'inline',
		build(ctx) {
			const holder = ctx.el('span', `pm-suggest-old${focused ? ' pm-suggest-focused' : ''}`);
			setLook(holder, { ...OLD_NODE_LOOK, backgroundColor: suggestionTint('old', focused) });
			holder.setAttribute('data-comment', id);
			const drawn = drawnOrNull(ctx, node);
			if (drawn) {
				holder.appendChild(drawn);
				// a formula draws no text decoration of its own
				const line = ctx.el('span');
				setLook(line, STRIKE_LOOK);
				holder.appendChild(line);
			} else {
				holder.textContent = node.textContent;
				struck(holder);
			}
			return holder;
		}
	};
}

/** old words in the line, struck, as one form per stretch of words and one per formula among them */
export function oldWordsForms(schema: Schema, runs: readonly OldRun[], id: string, focused: boolean): CanvasWidget[] {
	const forms: CanvasWidget[] = [];
	let words: OldRun[] = [];
	for (const run of runs) {
		if (!run.node?.isInline || !isSelfRendered(run.node)) {
			words.push(run);
			continue;
		}
		if (words.length) forms.push(oldWordsForm(schema, words, id, focused));
		words = [];
		forms.push(oldNodeForm(run.node, id, focused));
	}
	if (words.length) forms.push(oldWordsForm(schema, words, id, focused));
	return forms;
}

// gone blocks take a block's room, drawn as the document draws them, struck, with a minus in the gutter as a diff marks them
const GONE_LOOK: StyleLook = {
	display: 'block',
	margin: '0.35em 0',
	padding: '0.15em 0.3em',
	borderRadius: 'calc(var(--radius-base) * 0.5)',
	userSelect: 'none'
};
const MINUS_LOOK: StyleLook = {
	position: 'absolute',
	right: '100%',
	paddingRight: '0.4em',
	color: 'var(--diff-delete-tint)',
	fontWeight: 'bold',
	textDecoration: 'none'
};
const RAW_LOOK: StyleLook = { margin: '0', whiteSpace: 'pre-wrap', backgroundColor: 'transparent' };
const RAW_CODE_LOOK: StyleLook = { padding: '0', backgroundColor: 'transparent' };

// the source as written, where the editor cannot draw the blocks
function rawSource(ctx: FaceBuildContext, source: string): FaceElement {
	const pre = ctx.el('pre');
	setLook(pre, RAW_LOOK);
	const code = ctx.el('code');
	setLook(code, RAW_CODE_LOOK);
	code.textContent = source;
	pre.appendChild(code);
	return pre;
}

function struck(el: FaceElement): FaceElement {
	setLook(el, { textDecoration: 'line-through' });
	for (const child of el.children) struck(child);
	return el;
}

// a minus in the gutter of each block, as a diff marks each line it takes out
function minusRow(ctx: FaceBuildContext, content: FaceElement): FaceElement {
	const row = ctx.el('div');
	setLook(row, { position: 'relative' });
	const minus = ctx.el('span');
	setLook(minus, MINUS_LOOK);
	minus.textContent = '\u2212';
	row.appendChild(minus);
	row.appendChild(content);
	return row;
}

function drawnRows(ctx: FaceBuildContext, blocks: readonly PMNode[], source: string): FaceElement[] {
	const draw = ctx.drawNodes;
	if (!draw) return [minusRow(ctx, rawSource(ctx, source))];
	try {
		return blocks.map((block) => minusRow(ctx, struck(draw(Fragment.from(block)))));
	} catch {
		return [minusRow(ctx, rawSource(ctx, source))];
	}
}

function oldBlocksForm(blocks: readonly PMNode[], source: string, id: string, focused: boolean): CanvasWidget {
	return {
		kind: 'block',
		build(ctx) {
			const holder = ctx.el('div', `pm-suggest-old pm-suggest-gone${focused ? ' pm-suggest-focused' : ''}`);
			setLook(holder, { ...GONE_LOOK, backgroundColor: suggestionTint('old', focused) });
			holder.setAttribute('data-comment', id);
			for (const row of drawnRows(ctx, blocks, source)) holder.appendChild(row);
			return holder;
		}
	};
}

/** blocks a change took out, in a block of their own; `source` is what they were written as */
export function goneBlocksForm(blocks: readonly PMNode[], source: string, id: string, focused: boolean): CanvasWidget {
	return oldBlocksForm(blocks, source, id, focused);
}

/** a node's old form: a block in its own block, an inline one in the line */
export function wasNodeForm(was: PMNode, source: string, id: string, focused: boolean): CanvasWidget {
	return was.isBlock ? oldBlocksForm([was], source, id, focused) : oldNodeForm(was, id, focused);
}

/** a bar where a break is put in or taken out, the way a diff marks one */
export function breakForm(way: 'added' | 'removed', focused: boolean): CanvasWidget {
	return {
		kind: 'inline',
		build(ctx) {
			const bar = ctx.el('span', `pm-suggest-break pm-suggest-break-${way}${focused ? ' pm-suggest-focused' : ''}`);
			setLook(bar, { ...BREAK_LOOK, backgroundColor: BREAK_COLORS[way] });
			return bar;
		}
	};
}

const PLUS_HOLDER_LOOK: StyleLook = { display: 'inline-block', position: 'relative', width: '0', height: '1em' };
const PLUS_LOOK: StyleLook = { ...MINUS_LOOK, top: '0', lineHeight: '1em', color: 'var(--diff-insert-tint)', paddingRight: '0.5em' };

/** a plus in the gutter of a block the change put in whole, lined up with the minus of blocks it took out */
export function plusForm(): CanvasWidget {
	return {
		kind: 'inline',
		build(ctx) {
			const holder = ctx.el('span');
			setLook(holder, PLUS_HOLDER_LOOK);
			const plus = ctx.el('span');
			setLook(plus, PLUS_LOOK);
			plus.textContent = '+';
			holder.appendChild(plus);
			return holder;
		}
	};
}

const PLUS_BLOCK_LOOK: StyleLook = { display: 'block', position: 'relative', height: '0' };

/** the plus of a block that draws its own content, standing in the gutter at its top */
export function plusBlockForm(): CanvasWidget {
	return {
		kind: 'block',
		build(ctx) {
			const holder = ctx.el('div');
			setLook(holder, PLUS_BLOCK_LOOK);
			const plus = ctx.el('span');
			setLook(plus, { ...PLUS_LOOK, lineHeight: 'var(--leading-relaxed)' });
			plus.textContent = '+';
			holder.appendChild(plus);
			return holder;
		}
	};
}
