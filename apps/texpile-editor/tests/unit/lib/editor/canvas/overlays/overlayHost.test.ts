// @vitest-environment jsdom
// a node view's overlays mounted beside view.dom: shown while the caret is in their node, gone when it leaves
import { expect, it } from 'vitest';
import { flushSync } from 'svelte';
import { EditorState, TextSelection } from 'prosemirror-state';
import type { CanvasNodeViewConstructor, VisualView } from '$lib/editor/canvas';
import { schema } from '$lib/languages/latex/schema/latexPMSchema';
import OverlayProbe from './OverlayProbe.svelte';
import { createTestCanvasView, settleTestView } from '../testing/testCanvasView';

const paragraph: CanvasNodeViewConstructor = (_node, view) => {
	const dom = view.canvas.build.el('p');
	return {
		dom,
		contentDOM: dom,
		overlays: () => [
			{ key: 'gear', component: OverlayProbe, props: { label: 'Gear' }, anchor: {}, placement: 'inFlow', when: 'caretInside' }
		]
	};
};

function shownOverlays(view: VisualView): string[] {
	const layer = view.dom.previousElementSibling;
	return [...(layer?.querySelectorAll('[data-overlay-key]') ?? [])].map((el) => el.textContent ?? '');
}

async function moveCaret(view: ReturnType<typeof createTestCanvasView>, pos: number): Promise<void> {
	view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
	await settleTestView(view);
	flushSync();
}

it('mounts a node view overlay before view.dom while the caret is inside and moves it with the caret', async () => {
	const doc = schema.nodes.doc.create(null, [
		schema.nodes.paragraph.create(null, schema.text('Words.')),
		schema.nodes.paragraph.create(null, schema.text('More.'))
	]);
	const state = EditorState.create({ doc });
	const second = doc.firstChild!.nodeSize;
	const view = createTestCanvasView(state, { props: { nodeViews: { paragraph } } });
	await settleTestView(view);
	flushSync();
	expect(view.dom.previousElementSibling?.classList.contains('canvas-overlay-layer')).toBe(true);
	expect(shownOverlays(view)).toEqual(['Gear']);
	const first = view.dom.previousElementSibling!.querySelector<HTMLElement>('[data-overlay-key]')!.style.top;
	await moveCaret(view, second + 2);
	expect(shownOverlays(view)).toEqual(['Gear']);
	expect(view.dom.previousElementSibling!.querySelector<HTMLElement>('[data-overlay-key]')!.style.top).not.toBe(first);
});

it('keeps an overlay mounted while its node view is built again, so its state lives on', async () => {
	const rebuilt: CanvasNodeViewConstructor = (node, view, getPos) => ({
		...paragraph(node, view, getPos, [], null as never),
		update: () => false
	});
	const doc = schema.nodes.doc.create(null, [schema.nodes.paragraph.create(null, schema.text('Words.'))]);
	const view = createTestCanvasView(EditorState.create({ doc }), { props: { nodeViews: { paragraph: rebuilt } } });
	await settleTestView(view);
	flushSync();
	const before = view.dom.previousElementSibling!.querySelector('[data-overlay-key]');
	expect(before).not.toBeNull();
	view.dispatch(view.state.tr.insertText('More ', 1));
	await settleTestView(view);
	flushSync();
	expect(view.dom.previousElementSibling!.querySelector('[data-overlay-key]')).toBe(before);
});
