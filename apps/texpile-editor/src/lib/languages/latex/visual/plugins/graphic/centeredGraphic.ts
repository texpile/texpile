import type { SyntaxNode } from '@lezer/common';
import { bodyOf, inlineImageOf, sliceOf, type PmNode, type TreeImport } from '$lib/languages/latex/visual/core/document';

/** `{\centering \includegraphics{...}\par}`: the picture, centered on a line of its own, the group kept as written around it */
export function centeredGraphicOf(im: TreeImport, group: SyntaxNode): PmNode[] | null {
	const units = im.core.unitsIn(bodyOf(group)).filter((u) => u.piece.kind !== 'space');
	const [centering, graphic, par] = units.map((u) => u.call);
	if (units.length !== 3 || centering?.name !== 'centering' || centering.args.length || graphic?.name !== 'includegraphics') return null;
	if (par?.name !== 'par' || graphic.raw != null) return null;
	const picture = inlineImageOf(im, graphic)?.[0];
	if (!picture) return null;
	const around = { before: sliceOf(im, { from: group.from, to: graphic.from }), after: sliceOf(im, { from: graphic.to, to: group.to }) };
	return [im.core.node('inline_image', { ...picture.attrs, ...around })];
}
