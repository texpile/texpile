import { textOnFill, type StyleLook } from '$lib/editor/canvas';
import type { CellAlign, CellEdges, RuleWeight } from '../rules/tableRules';

export const DEFAULT_CELL_MIN_WIDTH = 100;

const RULE = 'var(--color-surface-950-50)';
const GUIDE = 'var(--color-surface-300-700)';
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
type Side = (typeof SIDES)[number];
const WEIGHTS: Record<RuleWeight, { width: string; style: string }> = {
	light: { width: '1px', style: 'solid' },
	heavy: { width: '2px', style: 'solid' },
	double: { width: '3px', style: 'double' }
};

export const WRAPPER_LOOK: StyleLook = { position: 'relative', margin: 'calc(var(--spacing) * 4) 0' };
export const CHROME_LOOK: StyleLook = { display: 'flex', flexDirection: 'column' };
export const TOOLS_LOOK: StyleLook = {
	position: 'absolute',
	top: '0px',
	right: '0px',
	zIndex: '1',
	display: 'flex',
	alignItems: 'center',
	gap: 'calc(var(--spacing) * 1)'
};
export const CONTENT_LOOK: StyleLook = {
	display: 'flex',
	flexDirection: 'column',
	maxWidth: '100%',
	// no scrollbar in the editor (Louis 2026-12-10): a table narrows to the column
	overflow: 'hidden',
	gap: 'calc(var(--spacing) * 2)'
};
export const CAPTION_LOOK: StyleLook = {
	textAlign: 'center',
	padding: '0 calc(var(--spacing) * 8)',
	cursor: 'text',
	minHeight: 'calc(var(--spacing) * 6)'
};
export const CAPTION_PREFIX_LOOK: StyleLook = { fontWeight: '600', color: 'var(--muted-text)', marginRight: '0.25em' };
export const NOTES_LOOK: StyleLook = {
	fontSize: '0.75rem',
	marginTop: 'calc(var(--spacing) * 2)',
	color: 'var(--muted-text)',
	fontStyle: 'italic',
	padding: 'calc(var(--spacing) * 1) calc(var(--spacing) * 2)',
	borderRadius: 'var(--radius-base)',
	cursor: 'text',
	minHeight: 'calc(var(--spacing) * 6)'
};
export const GRID_HOLDER_LOOK: StyleLook = { pointerEvents: 'none', overflow: 'visible', margin: '0px', padding: '0px' };
export const SELECTED_CELL_LOOK: StyleLook = {
	position: 'absolute',
	top: '0px',
	right: '0px',
	bottom: '0px',
	left: '0px',
	zIndex: '2',
	pointerEvents: 'none',
	backgroundColor: 'var(--editor-selection)'
};

const SIDE_MARGINS: Record<CellAlign, StyleLook> = {
	left: {},
	center: { marginLeft: 'auto', marginRight: 'auto' },
	right: { marginLeft: 'auto' }
};

/** the table element: fixed layout, the width the columns state or the column's; `natural`: the side of one as wide as its cells;
 * `tracks`: the cols carry a Typst table's tracks, which auto layout sizes */
export function gridLook(
	width: { fixed: boolean; total: number } | null,
	natural: CellAlign | null,
	inFloat: boolean,
	scale: number | null = null,
	tracks = false
): StyleLook {
	return {
		fontSize: scale ? `calc(var(--text-base) * ${scale})` : 'var(--text-base)',
		pointerEvents: 'auto',
		tableLayout: tracks ? 'auto' : 'fixed',
		overflow: 'hidden',
		margin: inFloat ? '0px' : 'calc(var(--spacing) * 4) 0',
		...(natural ? { width: 'auto', ...SIDE_MARGINS[natural] } : {}),
		// a table whose cells state no widths fills the column, as the DOM editor's w-full did
		...(!natural && !width?.fixed ? { width: '100%' } : {}),
		// Louis 2026-12-10: no scrollbar in the editor, so a table wider than the column narrows its columns in step
		...(width?.fixed ? { width: `${width.total}px`, maxWidth: '100%' } : {})
	};
}

// the table draws a guide over the cells, dashes across a trimmed rule
function unguidedSides(edges: CellEdges | null): Set<Side> {
	const sides = new Set<Side>();
	if (edges?.topTrim && edges.top) sides.add('Top');
	if (edges?.bottomBelow || (edges?.bottomTrim && edges.bottom)) sides.add('Bottom');
	return sides;
}

type CellOptions = { printed: boolean; header: boolean; edges: CellEdges | null; guide: boolean };

/** a cell as it prints: its own rules as solid sides, a dashed guide on the others that shows while the pointer or the caret is in the table */
export function cellLook({ printed, header, edges, guide }: CellOptions): StyleLook {
	const base: Record<string, string> = {
		position: 'relative',
		verticalAlign: 'top',
		minWidth: `${DEFAULT_CELL_MIN_WIDTH}px`,
		overflowWrap: 'anywhere',
		padding: 'calc(var(--spacing) * 1) calc(var(--spacing) * 2)'
	};
	if (edges?.padX) base.padding = `calc(var(--spacing) * 1) ${edges.padX}`;
	if (!printed) {
		Object.assign(base, { border: '1px solid var(--color-surface-200-800)', fontWeight: header ? '600' : 'inherit' });
		if (edges?.align) base.textAlign = edges.align;
		return base;
	}
	const rules: Record<Side, RuleWeight | null> = {
		Top: edges?.topTrim ? null : (edges?.top ?? null),
		Bottom: edges?.bottomTrim ? null : (edges?.bottom ?? null),
		Left: edges?.left ?? null,
		Right: edges?.right ?? null
	};
	const unguided = unguidedSides(edges);
	for (const side of SIDES) {
		const weight = rules[side] && WEIGHTS[rules[side]];
		base[`border${side}Width`] = weight?.width ?? '1px';
		base[`border${side}Style`] = weight?.style ?? 'dashed';
		base[`border${side}Color`] = weight ? RULE : guide && !unguided.has(side) ? GUIDE : 'transparent';
	}
	base.fontWeight = 'inherit';
	// a fill keeps its paper color on any theme, and its text the color it prints in
	if (edges?.fill) Object.assign(base, { backgroundColor: edges.fill, color: textOnFill(edges.fill) });
	// a header cell takes the side of the text around it too, where a th would center
	base.textAlign = edges?.align ?? 'inherit';
	return base;
}

// booktabs' \cmidrulekern
const TRIM = '0.5em';

/** a trimmed rule over the cell's top edge, or its bottom one under the table's last row */
export function trimmedRuleLook(edges: CellEdges | null): StyleLook | null {
	const top = edges?.topTrim && edges.top ? { trim: edges.topTrim, weight: WEIGHTS[edges.top] } : null;
	const bottom = edges?.bottomTrim && edges.bottom ? { trim: edges.bottomTrim, weight: WEIGHTS[edges.bottom] } : null;
	const rule = top ?? bottom;
	if (!rule) return null;
	const side = top ? 'Top' : 'Bottom';
	return {
		position: 'absolute',
		// on the cell's own border, whose width a screen scale rounds to whole pixels
		[top ? 'bottom' : 'top']: '100%',
		// an untrimmed end reaches over the cell's side to meet the next cell's part of the rule
		left: rule.trim === 'end' ? '-1px' : TRIM,
		right: rule.trim === 'start' ? '-1px' : TRIM,
		height: '0px',
		pointerEvents: 'none',
		[`border${side}Width`]: rule.weight.width,
		[`border${side}Style`]: rule.weight.style,
		[`border${side}Color`]: RULE
	};
}

/** the guide under the pointer: the sides that print no rule, as the hover delta of a cell */
export function cellHoverLook(edges: CellEdges | null): StyleLook {
	const rules: Record<Side, unknown> = {
		Top: edges?.top,
		Bottom: edges?.bottom || edges?.bottomBelow,
		Left: edges?.left,
		Right: edges?.right
	};
	return Object.fromEntries(SIDES.filter((side) => !rules[side]).map((side) => [`border${side}Color`, GUIDE]));
}
