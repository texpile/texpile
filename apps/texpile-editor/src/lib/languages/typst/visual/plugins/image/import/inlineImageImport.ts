// pictures in the line: `#image(..)` alone in its paragraph, which typst sets on a line of its own, and `#box(image(..))`
// among words. An `#image(..)` among words breaks typst's paragraph and stays a chip
import type { SyntaxNode } from '@lezer/common';
import {
	aloneWithLabel,
	CALL_PUNCT,
	children,
	noteSpans,
	standsFor,
	type PmMark,
	type PmNode,
	type TypstImport,
	type TypstSeg
} from '$lib/languages/typst/visual/core/document';
import { anyImageParts, type ImageParts } from './imageImport';
import { spelledAs } from '../inlineImageSpelling';

function boxedImageParts(call: SyntaxNode, src: string): ImageParts | null {
	const ident = call.firstChild;
	if (call.name !== 'FuncCall' || !ident || src.slice(ident.from, ident.to) !== 'box') return null;
	const args = ident.nextSibling;
	if (!args || args.name !== 'Args' || args.nextSibling) return null;
	const real = children(args).filter((c) => !CALL_PUNCT.includes(c.name));
	return real.length === 1 ? anyImageParts(real[0], src) : null;
}

function pictureNode(im: TypstImport, hash: SyntaxNode, call: SyntaxNode, parts: ImageParts, marks: PmMark[]): PmNode {
	const node = im.core.node('inline_image', { src: parts.src, options: parts.options, crop: parts.crop ?? null });
	const placed = im.core.withMarks(noteSpans(node, standsFor(1, hash.from, call.to)), marks);
	return spelledAs(placed, im.src.slice(hash.from, call.to));
}

export function boxedPictureCall(im: TypstImport, hash: SyntaxNode, call: SyntaxNode, marks: PmMark[]): PmNode[] | null {
	const parts = boxedImageParts(call, im.src);
	return parts && [pictureNode(im, hash, call, parts, marks)];
}

export function lonePictureSeg(im: TypstImport, kids: SyntaxNode[], i: number): { seg: TypstSeg; next: number } | null {
	const hash = kids[i];
	const call = kids[i + 1];
	const parts = anyImageParts(call, im.src);
	const alone = parts ? aloneWithLabel(kids, i + 2, im.src) : null;
	if (!parts || !alone || alone.label) return null;
	const paragraph = im.core.node('paragraph', null, [pictureNode(im, hash, call, parts, [])]);
	return { seg: { blocks: [paragraph], from: hash.from, to: call.to }, next: alone.next };
}
