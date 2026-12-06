// how a picture in the line is written: as the file had it, else `#image(..)` alone in its paragraph and `#box(image(..))`
// among words, which typst needs to keep it in the line
import type { Node } from 'prosemirror-model';
import { imageCallSource } from './imageSave';

// kept by node like a reference's: a changed picture is a new node and is written afresh
const fileSpellings = new WeakMap<Node, string>();

export function spelledAs<T extends Node>(node: T, text: string): T {
	fileSpellings.set(node, text);
	return node;
}

function isLabelChip(node: Node): boolean {
	return node.type.name === 'inline_latex' && /^<[^<>\s]+>$/.test(node.textContent);
}

function aloneIn(parent: Node, node: Node): boolean {
	let alone = true;
	parent.forEach((child) => {
		if (child !== node && (child.isText ? child.text!.trim() : !isLabelChip(child))) alone = false;
	});
	return alone;
}

export function inlineImageSource(node: Node, parent: Node): string {
	const alone = aloneIn(parent, node);
	const spelled = fileSpellings.get(node);
	if (spelled != null && (alone || spelled.startsWith('#box('))) return spelled;
	const call = imageCallSource(node);
	return alone ? `#${call}` : `#box(${call})`;
}
