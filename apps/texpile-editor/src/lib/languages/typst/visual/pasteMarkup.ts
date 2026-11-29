import { Fragment, Slice, type Node as PMNode } from 'prosemirror-model';
import { typstSyntax } from './core/reading/typstCall';
import { typstToProseMirror } from './convert/converter';

// what makes pasted text Typst rather than plain words: "issue #12", "1. one" and "a * b * c" stay words
function marksTypst(name: string, from: number, to: number, text: string): boolean {
	if (name === 'Heading' || name === 'ListItem' || name === 'TermItem') return true;
	if (name === 'EnumItem') return text[from] === '+';
	if (name === 'Hash') return /[\p{L}_]/u.test(text[to] ?? '');
	if (name === 'Strong' || name === 'Emph') return /[^\s*_]/.test(text[from + 1] ?? ' ');
	return name === 'Raw' && text.startsWith('```', from);
}

export function hasTypstMarkup(text: string): boolean {
	let found = false;
	typstSyntax(text)
		.toTree()
		.iterate({
			enter: (n) => {
				if (found) return false;
				found = marksTypst(n.name, n.from, n.to, text);
			}
		});
	return found;
}

/** null when it reads as nothing. The parse knows nothing of this document, so the blocks carry no origins */
export function typstSourceSlice(text: string): Slice | null {
	try {
		const blocks: PMNode[] = [];
		typstToProseMirror(text).doc.forEach((block) => blocks.push(block));
		if (!blocks.length) return null;
		// a single paragraph merges inline into the current one; anything more structured inserts as whole blocks
		const open = blocks.length === 1 && blocks[0].type.name === 'paragraph' ? 1 : 0;
		return new Slice(Fragment.fromArray(blocks), open, open);
	} catch {
		return null;
	}
}
