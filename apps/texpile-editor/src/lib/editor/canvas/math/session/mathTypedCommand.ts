import { mathUnchanged, mathWriteBack } from '$lib/editor/visual/extensions/mathlivebridge/mlEquivalent';
import type { CanvasMathSession } from './mathSession';

/** a command still being typed (\int) goes into the formula when it is left, after the update that left it */
export function commitTypedCommand(session: CanvasMathSession): void {
	const { field, view, node, pos } = session;
	if (field.mode !== 'latex') return;
	field.executeCommand(['complete', 'accept-all'] as never);
	const text = session.contentOf();
	if (!text.length || mathUnchanged(session.syntax, node.textContent, text)) return;
	queueMicrotask(() => {
		if (view.isDestroyed || view.state.doc.nodeAt(pos) !== node) return;
		view.dispatch(
			view.state.tr.replaceWith(
				pos + 1,
				pos + node.nodeSize - 1,
				view.state.schema.text(mathWriteBack(session.syntax, node.textContent, text))
			)
		);
	});
}
