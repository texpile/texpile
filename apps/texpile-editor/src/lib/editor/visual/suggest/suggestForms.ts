// the canvas forms of a suggestion's widgets: a break as a bar, a plus or minus in the gutter of a whole block
import type { CanvasWidget, StyleLook } from '$lib/editor/canvas';
import { setLook } from '$lib/editor/canvas';

const TINTS = {
	added: ['var(--diff-insert-tint)', 18, 34],
	removed: ['var(--diff-delete-tint)', 16, 30]
} as const;

/** a suggestion's color at two strengths, so a focused one stands out of its neighbors */
export function suggestionTint(kind: keyof typeof TINTS, focused: boolean): string {
	const [color, plain, strong] = TINTS[kind];
	return `color-mix(in srgb, ${color} ${focused ? strong : plain}%, transparent)`;
}

// prosemirror-view's widget API wants an element; the canvas lays the widget out from its form
export function widgetHolder(): HTMLElement {
	return document.createElement('span');
}

const BREAK_LOOK: StyleLook = {
	display: 'inline-block',
	width: '2px',
	height: '1.05em',
	verticalAlign: 'text-bottom',
	borderRadius: '1px',
	marginLeft: '0.12em',
	marginRight: '0.12em'
};

export function breakForm(kind: keyof typeof TINTS, focused: boolean): CanvasWidget {
	return {
		kind: 'inline',
		build(ctx) {
			const bar = ctx.el('span', `pm-suggest-break pm-suggest-break-${kind}${focused ? ' pm-suggest-focused' : ''}`);
			setLook(bar, { ...BREAK_LOOK, backgroundColor: TINTS[kind][0] });
			return bar;
		}
	};
}

const SIGN_LOOK: StyleLook = {
	position: 'absolute',
	right: '100%',
	top: '0',
	lineHeight: '1em',
	paddingRight: '0.5em',
	fontWeight: 'bold',
	textDecoration: 'none'
};
const INLINE_HOLDER_LOOK: StyleLook = { display: 'inline-block', position: 'relative', width: '0', height: '1em' };
const BLOCK_HOLDER_LOOK: StyleLook = { display: 'block', position: 'relative', height: '0' };

/** a plus or minus in the gutter of a block the change put in or took out whole; `block` for one that draws its own content,
 *  `listed` for an item's words, whose gutter holds its bullet */
export function signForm(kind: keyof typeof TINTS, block: boolean, listed = false): CanvasWidget {
	return {
		kind: block ? 'block' : 'inline',
		leading: true,
		build(ctx) {
			const holder = ctx.el(block ? 'div' : 'span');
			setLook(holder, block ? BLOCK_HOLDER_LOOK : INLINE_HOLDER_LOOK);
			const sign = ctx.el('span');
			setLook(sign, {
				...SIGN_LOOK,
				color: TINTS[kind][0],
				...(block ? { lineHeight: 'var(--leading-relaxed)' } : {}),
				...(listed ? { paddingRight: '1.75em' } : {})
			});
			sign.textContent = kind === 'added' ? '+' : '−';
			holder.appendChild(sign);
			return holder;
		}
	};
}
