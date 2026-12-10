// chips drawn on a line of their own (\vspace, a comment line, a divider): the line holds no caret but the chip selected
import type { CaretPlace, LineGeometry } from '../contracts/geometryTypes';
import type { VisualView } from '../contracts/viewTypes';
import { caretPolicyAt, caretPolicyOf } from '../geometry/caretPolicy';

/** the chip on a line of its own that `line` holds, which a move to the line selects */
export function ownLineChipOn(view: VisualView, line: LineGeometry): number | undefined {
	let found: number | undefined;
	view.state.doc.nodesBetween(line.from, line.to, (node, pos) => {
		if (found === undefined && node.isInline && !node.isText && pos >= line.from && caretPolicyAt(view, pos) === 'ownLine') found = pos;
		return found === undefined;
	});
	return found;
}

/** a caret right before such a chip, after words, stands at the end of the words' line: typing there adds to them */
export function caretBeforeLineChip(view: VisualView, place: CaretPlace): CaretPlace {
	if (place.affinity < 0) return place;
	const $pos = view.state.doc.resolve(place.pos);
	const { nodeBefore, nodeAfter } = $pos;
	if (!nodeBefore || !nodeAfter || nodeAfter.isText || caretPolicyOf(view, nodeAfter) !== 'ownLine') return place;
	return nodeBefore.isText || caretPolicyOf(view, nodeBefore) !== 'ownLine' ? { pos: place.pos, affinity: -1 } : place;
}
