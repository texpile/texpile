// a paragraph drawn from its toDOM, with a label in the left margin when it is \noindent, which looks like no command at all
import type { Node as PMNode } from 'prosemirror-model';
import type { CanvasNodeView } from '../contracts/nodeViewTypes';
import type { VisualView } from '../contracts/viewTypes';
import { NOINDENT_LABEL_TAG } from '../style/base/coreNodeLooks';
import { faceElement, type FaceElement } from '../tree/faceElement';
import { renderToDom } from '../views/viewRegistry';

// shortened because the margin is 48px, and holds the block handle too, which drops below it
function noindentLabel(): FaceElement {
	const label = faceElement(NOINDENT_LABEL_TAG);
	label.generated = true;
	label.textContent = '\\noind';
	return label;
}

export function paragraphNodeView(node: PMNode, view: VisualView): CanvasNodeView {
	const { dom, contentDOM } = renderToDom(node, view.canvas.build.checkbox);
	if (node.attrs.indent === 'noindent') dom.generatedBefore = noindentLabel();
	return { dom, contentDOM, update: (next) => next.sameMarkup(node) };
}
