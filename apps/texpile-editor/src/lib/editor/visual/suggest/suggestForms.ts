// the canvas form of a suggestion's break: a bar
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
