// a press inside a formula (13.8): the formula selected, its session started or kept, MathLive's pointer logic at the point
import { NodeSelection } from 'prosemirror-state';
import type { MathPointerCapture } from 'mathlive';
import type { CanvasPointerEvent, FaceDrag, FaceEventContext, FaceHandOff } from '../../contracts/faceTypes';
import type { VisualView } from '../../contracts/viewTypes';
import type { CanvasMathSession } from './mathSession';
import { formulaFieldRect } from './mathGeometryHost';
import { macroCallAt } from './mathMacroKeys';
import { openMathMacroPanel } from './mathMacroPanel';
import { forgetPickedSelection } from '../../interaction/pointer/pickedSelection';

const pressing = new WeakMap<VisualView, FaceEventContext>();

function sessionOf(view: VisualView): CanvasMathSession | null {
	const nested = view.canvas.nested();
	return nested?.kind === 'math' ? (nested as CanvasMathSession) : null;
}

function insideField(view: VisualView, pos: number, event: Pick<MouseEvent, 'clientX' | 'clientY'>): boolean {
	const node = view.state.doc.nodeAt(pos);
	const box = node && formulaFieldRect(view, pos, node.isBlock);
	return !!box && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
}

// a few px of slack: a selection run to the formula's edge overshoots it
const LEAVE_PX = 8;

function leftField(view: VisualView, pos: number, event: MouseEvent): boolean {
	const node = view.state.doc.nodeAt(pos);
	const box = node && formulaFieldRect(view, pos, node.isBlock);
	if (!box) return false;
	const { clientX: x, clientY: y } = event;
	return x < box.left - LEAVE_PX || x > box.right + LEAVE_PX || y < box.top - LEAVE_PX || y > box.bottom + LEAVE_PX;
}

function plainPress(event: CanvasPointerEvent): boolean {
	return !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
}

function anchorOf(session: CanvasMathSession | null): number {
	const selection = session?.field.selection;
	const range = selection?.ranges[0];
	if (!range) return 0;
	return selection.direction === 'backward' ? range[1] : range[0];
}

/** a drag that left the formula, selecting it whole: back over it, the formula's own range from where the drag began */
function handOffFrom(view: VisualView, pos: number, anchor: number, event: MouseEvent): FaceHandOff | null {
	const node = view.state.doc.nodeAt(pos);
	if (!node || !leftField(view, pos, event)) return null;
	return { from: pos, to: pos + node.nodeSize, back: (e) => backIntoFormula(view, pos, anchor, e) };
}

function selectFrom(session: CanvasMathSession, anchor: number, event: MouseEvent): void {
	const { field } = session;
	const at = field.getOffsetFromPoint(event.clientX, event.clientY);
	if (at < 0) return;
	field.selection = { ranges: [[Math.min(anchor, at), Math.max(anchor, at)]], direction: at < anchor ? 'backward' : 'forward' };
}

function backIntoFormula(view: VisualView, pos: number, anchor: number, event: MouseEvent): FaceDrag | null {
	if (!insideField(view, pos, event)) return null;
	forgetPickedSelection(view);
	view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)).setMeta('pointer', true));
	const session = sessionOf(view);
	if (session?.pos !== pos) return null;
	selectFrom(session, anchor, event);
	return {
		move: (e) => selectFrom(session, anchor, e),
		release: () => {},
		cursor: 'text',
		handOff: (e) => handOffFrom(view, pos, anchor, e)
	};
}

/** MathLive's pointer tracker on the canvas: the press's face capture forwards the moves until the release */
export function mathPointerCapture(view: VisualView): MathPointerCapture {
	return {
		start(onMove, onEnd) {
			const ctx = pressing.get(view);
			const pos = ctx?.pos() ?? -1;
			ctx?.capture({
				move: (event) => onMove(event),
				release: () => onEnd(),
				cursor: 'text',
				handOff: (event) => handOffFrom(view, pos, anchorOf(sessionOf(view)), event)
			});
		},
		stop() {}
	};
}

/** the left button on a formula: MathLive places its caret at the point, by the midline rule, or extends with Shift */
export function pressFormula(event: CanvasPointerEvent, ctx: FaceEventContext): boolean {
	if (event.button !== 0) return false;
	const { view } = ctx;
	const pos = ctx.pos();
	// beside a display the press is the text's: the caret goes after it
	if (!insideField(view, pos, event)) return false;
	let session = sessionOf(view);
	// on a focused editor too, for the iOS keyboard (pointerMachine.ts)
	view.focus();
	if (session?.pos !== pos) {
		forgetPickedSelection(view);
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)).setMeta('pointer', true));
		session = sessionOf(view);
	}
	if (session?.pos !== pos) return true;
	const call = plainPress(event) && view.editable ? macroCallAt(session, event.clientX, event.clientY) : null;
	if (call !== null && openMathMacroPanel(session, call)) return true;
	pressing.set(view, ctx);
	try {
		session.field.onPointerDown(event as unknown as MouseEvent);
	} finally {
		pressing.delete(view);
	}
	return true;
}
