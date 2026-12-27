// a paragraph drawn from its toDOM, with a label in the left margin when it is \noindent, which looks like no command at all
import type { Node as PMNode } from 'prosemirror-model';
import type { CanvasNodeView } from '../contracts/nodeViewTypes';
import type { StyleLook } from '../contracts/styleTypes';
import type { VisualView } from '../contracts/viewTypes';
import { renderToDom } from '../views/viewRegistry';
import { generatedPart } from './generatedPart';

// short and small because the margin is 48px and also holds the block handle, which drops below it
const NOINDENT_LABEL = '\\noind';
const NOINDENT_LOOK: StyleLook = {
	position: 'absolute',
	// on the first line's baseline
	top: 'calc(var(--text-base) * 0.33)',
	right: '100%',
	marginRight: '0.4em',
	color: 'var(--faint-text)',
	fontFamily: 'var(--font-mono)',
	fontSize: '0.7em',
	whiteSpace: 'nowrap',
	userSelect: 'none'
};

export function paragraphNodeView(node: PMNode, view: VisualView): CanvasNodeView {
	const { dom, contentDOM } = renderToDom(node, view.canvas.build.checkbox);
	if (node.attrs.indent === 'noindent') dom.generatedBefore = generatedPart(NOINDENT_LABEL, NOINDENT_LOOK);
	return { dom, contentDOM, update: (next) => next.sameMarkup(node) };
}
