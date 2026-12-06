import { expect, it } from 'vitest';
import { EditorState, NodeSelection } from 'prosemirror-state';
import { imageLayoutAt, imageLayoutChange } from '$lib/editor/visual/extensions/image/layout/imageLayout';
import { schema } from '$lib/languages/latex/schema/latexPMSchema';

const { doc, paragraph, inline_image } = schema.nodes;

it('lifts a picture in a sentence into a figure between its words, and puts it back in the text', () => {
	const picture = inline_image.create({ src: 'plot.png', options: 'width=2cm' });
	const state = EditorState.create({
		doc: doc.create(null, paragraph.create(null, [schema.text('Before '), picture, schema.text(' after.')]))
	});
	const lifted = imageLayoutChange(state, 8, 'figure')!;
	expect(lifted.doc.content.content.map((n) => `${n.type.name} ${n.textContent}`)).toEqual([
		'paragraph Before',
		'image ',
		'paragraph after.'
	]);
	const figure = lifted.selection as NodeSelection;
	expect(figure.node.attrs.options).toBe('width=2cm');
	const back = imageLayoutChange(state.apply(lifted), figure.from, 'inText')!;
	expect(back.doc.child(1).firstChild?.type.name).toBe('inline_image');
	expect(imageLayoutAt(state.apply(lifted).apply(back), back.selection.from)).toBe('inText');
});

it('sets Typst figures side by side as one figure holding a grid, and across the columns with scope parent', async () => {
	const { parseTypstFile, serializeTypstFile } = await import('$lib/languages/typst/visual/roundtrip');
	const meta = { preamble: '', postamble: '', hadDocumentEnv: false };
	const src = '#figure(image("a.png"), caption: [A])\n\n#figure(image("b.png"), caption: [B])\n';
	const state = EditorState.create({ doc: parseTypstFile(src).doc });
	const spanned = state.apply(imageLayoutChange(state, 0, 'spanColumns')!);
	expect(serializeTypstFile(meta, spanned.doc)).toContain('#figure(image("a.png"), placement: auto, scope: "parent", caption: [A])');
	expect(imageLayoutAt(spanned, 0)).toBe('spanColumns');
	const joined = state.apply(imageLayoutChange(state, 0, 'sideBySide')!);
	expect(serializeTypstFile(meta, joined.doc)).toBe(
		'#figure(grid(columns: 2, gutter: 1em, image("a.png"), image("b.png")), caption: [A])\n'
	);
});

it('makes a labeled Typst picture a figure that keeps the label', async () => {
	const { parseTypstFile, serializeTypstFile } = await import('$lib/languages/typst/visual/roundtrip');
	const state = EditorState.create({ doc: parseTypstFile('#image("a.png") <plot>\n').doc });
	expect(imageLayoutAt(state, 0)).toBe('inText');
	const figure = state.apply(imageLayoutChange(state, 0, 'figure')!);
	expect(serializeTypstFile({ preamble: '', postamble: '', hadDocumentEnv: false }, figure.doc)).toBe(
		'#figure(image("a.png"), caption: []) <plot>\n'
	);
});
