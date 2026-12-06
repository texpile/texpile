import type { PmNode } from '../../builders';
import { argText, mandatoryArgs, optionalArg } from '../walk/treeArgs';
import { argTextContent } from '../walk/argContent';
import type { TreeImport } from './treeImport';
import type { ImportCall } from '../convert/treeCalls';

function graphicAttrs(im: TreeImport, call: ImportCall): { src: string; options: string } | null {
	const braced = mandatoryArgs(call);
	if (!braced.length) return null;
	const opt = optionalArg(call);
	return { src: argTextContent(im, braced[braced.length - 1]), options: opt ? argText(im.src, opt) : '' };
}

/** the picture of a figure */
export function imageOf(im: TreeImport, call: ImportCall): PmNode[] | null {
	const graphic = graphicAttrs(im, call);
	return graphic && [im.core.node('image', { ...graphic, alt: null, title: null, label: null })];
}

/** an \includegraphics outside a figure, a box in the line as LaTeX sets it */
export function inlineImageOf(im: TreeImport, call: ImportCall): PmNode[] | null {
	const graphic = graphicAttrs(im, call);
	return graphic && [im.core.node('inline_image', graphic)];
}
