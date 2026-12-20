// a document's own colors as the paper shows them: its text colors kept readable on the editor page, a fill as written
// with the text in it drawn as printed (its own color as written, else black or white, whichever the fill shows)
import type { Mark } from 'prosemirror-model';
import type { CanvasMarkViewConstructor, CanvasMarkViews, MarkSurroundings } from '../contracts/nodeViewTypes';
import { documentInk, textOnFill } from '../style/theme/documentInk';
import { renderFaceSpec } from '../tree/faceDocument';
import { setLook } from '../tree/faceStyle';

/** the CSS colors a language's marks write: the text's color and the fill behind it, null where a mark sets none */
export type DocumentColors = {
	readonly ink: (mark: Mark) => string | null;
	readonly fill: (mark: Mark) => string | null;
};

const CSS_COLORS: DocumentColors = {
	ink: (mark) => (mark.type.name === 'textcolor' ? String(mark.attrs.color ?? 'black') : null),
	fill: (mark) => (mark.type.name === 'highlight' ? String(mark.attrs.color ?? 'yellow') : null)
};

function surroundingsKeyOf(colors: DocumentColors) {
	return ({ run, onFill }: MarkSurroundings) =>
		`${onFill || run.some((mark) => colors.fill(mark)) ? 'f' : ''}${run.some((mark) => colors.ink(mark)) ? 'i' : ''}`;
}

function colorView(colors: DocumentColors): CanvasMarkViewConstructor {
	function view(...[mark, , inline, { run, onFill }]: Parameters<CanvasMarkViewConstructor>): ReturnType<CanvasMarkViewConstructor> {
		const { dom, contentDOM } = renderFaceSpec(mark.type.spec.toDOM!(mark, inline));
		const ink = colors.ink(mark);
		const fill = colors.fill(mark);
		if (ink) setLook(dom, { color: onFill || run.some((other) => colors.fill(other)) ? ink : documentInk(ink) });
		if (fill) setLook(dom, { backgroundColor: fill, ...(run.some((other) => colors.ink(other)) ? {} : { color: textOnFill(fill) }) });
		return { dom, contentDOM };
	}
	return Object.assign(view, { surroundingsKey: surroundingsKeyOf(colors) });
}

/** `names`: the marks that carry colors; `colors` defaults to the core's textcolor and highlight holding CSS */
export function documentColorMarkViews(names: readonly string[] = ['textcolor', 'highlight'], colors = CSS_COLORS): CanvasMarkViews {
	const view = colorView(colors);
	return Object.fromEntries(names.map((name) => [name, view]));
}
