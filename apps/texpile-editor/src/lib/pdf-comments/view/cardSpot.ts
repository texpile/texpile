// Where a card stands beside the marks it belongs to, in the pane's own pixels
export type PaneRect = { left: number; top: number; right: number; bottom: number };

export const CARD_WIDTH = 246;
const GAP = 6;
const EDGE = 8;

/** the box around marks, from the window's pixels to the pane's */
export function around(marks: DOMRect[], pane: DOMRect): PaneRect | null {
	if (!marks.length) return null;
	return {
		left: Math.min(...marks.map((r) => r.left)) - pane.left,
		top: Math.min(...marks.map((r) => r.top)) - pane.top,
		right: Math.max(...marks.map((r) => r.right)) - pane.left,
		bottom: Math.max(...marks.map((r) => r.bottom)) - pane.top
	};
}

/** below the marks, above them when only that fits, else over the pane's foot */
export function cardSpot(marks: PaneRect, height: number, pane: { width: number; height: number }): { left: number; top: number } {
	const left = Math.max(EDGE, Math.min(marks.left, pane.width - CARD_WIDTH - EDGE));
	const below = marks.bottom + GAP;
	if (below + height <= pane.height - EDGE) return { left, top: below };
	const above = marks.top - GAP - height;
	return { left, top: above >= EDGE ? above : Math.max(EDGE, pane.height - EDGE - height) };
}
