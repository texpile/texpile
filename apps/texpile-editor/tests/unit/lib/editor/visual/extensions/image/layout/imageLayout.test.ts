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
