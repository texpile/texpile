import { expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import type { LayoutBox, LineBox, LineFragment, TextMeasure } from '$lib/editor/canvas/contracts/layoutTypes';
import type { PlacedTextblock } from '$lib/editor/canvas/geometry/lineIndex';
import { lineX } from '$lib/editor/canvas/geometry/positionMap';

function atom(from: number, x: number, width: number): LineFragment {
	return { kind: 'atomic', x, width, ascent: 10, descent: 3, box: {} as LayoutBox, from, to: from + 1 };
}

it('puts the edge of a source chip that starts mid-line at the fragment beside it, not at the line start', () => {
	// a word ends at 6, the chip opens at 7, its first character sits at 8
	const line = {
		y: 0,
		height: 20,
		baseline: 15,
		textTop: 2,
		textBottom: 18,
		from: 5,
		to: 9,
		fragments: [atom(5, 10, 20), atom(8, 40, 10)],
		hyphen: null,
		endExtension: 0
	} as LineBox;
	const textblock = { lines: [line], x: 0, y: 0 } as unknown as PlacedTextblock;
	const tools = { top: {} as PMNode, measure: {} as TextMeasure };
	expect(lineX(textblock, 0, 7, 1, tools)).toBe(40);
	expect(lineX(textblock, 0, 7, -1, tools)).toBe(30);
});
