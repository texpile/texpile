// A document as plain Markdown: pandoc's gfm falls back to HTML for figures, references and boxes, and writes math as
// $`x`$, which few editors read
import { mapNodes, type PandocDocument, type PandocNode } from './pandocTree';

function math(kind: string, tex: string): PandocNode {
	if (kind === 'InlineMath') return { t: 'RawInline', c: ['markdown', `$${tex.trim()}$`] };
	const body = tex
		.replace(/\\label\{[^}]*\}/g, '')
		.trim()
		.replace(/^\\begin\{equation\*?\}([\s\S]*)\\end\{equation\*?\}$/, '$1')
		.trim();
	return { t: 'RawInline', c: ['markdown', `\n$$\n${body}\n$$\n`] };
}

function captionParagraph(blocks: PandocNode[]): PandocNode[] {
	return blocks.map((block) => (block.t === 'Plain' || block.t === 'Para' ? { t: 'Para', c: [{ t: 'Emph', c: block.c }] } : block));
}

function plainNode(node: PandocNode): PandocNode | PandocNode[] | undefined {
	const parts = node.c as unknown[];
	switch (node.t) {
		case 'Math':
			return math((parts[0] as PandocNode).t, parts[1] as string);
		case 'Div':
		case 'Span':
			return parts[1] as PandocNode[];
		case 'Link':
			// gfm keeps no ids for these to land on
			return (parts[2] as [string, string])[0].startsWith('#') ? (parts[1] as PandocNode[]) : undefined;
		case 'Image':
			return { t: 'Image', c: [['', [], []], parts[1], parts[2]] };
		case 'Figure': {
			const content = (parts[2] as PandocNode[]).map((block) => (block.t === 'Plain' ? { ...block, t: 'Para' } : block));
			return [...content, ...captionParagraph((parts[1] as [unknown, PandocNode[]])[1])];
		}
	}
	return undefined;
}

/** the title, authors and abstract, which gfm keeps in no place of their own */
function titleBlocks(meta: PandocDocument['meta']): PandocNode[] {
	const blocks: PandocNode[] = [];
	if (meta.title?.t === 'MetaInlines') blocks.push({ t: 'Header', c: [1, ['', [], []], meta.title.c] });
	const authors = meta.author?.t === 'MetaList' ? (meta.author.c as PandocNode[]) : meta.author ? [meta.author] : [];
	for (const author of authors) if (author.t === 'MetaInlines') blocks.push({ t: 'Para', c: author.c });
	if (meta.abstract?.t === 'MetaBlocks')
		blocks.push({ t: 'Para', c: [{ t: 'Strong', c: [{ t: 'Str', c: 'Abstract' }] }] }, ...(meta.abstract.c as PandocNode[]));
	return blocks;
}

export function shapeForMarkdown(document: PandocDocument): PandocDocument {
	const title = titleBlocks(document.meta);
	const titled = title[0]?.t === 'Header';
	const blocks = titled
		? mapNodes(document.blocks, (node) => {
				if (node.t !== 'Header') return;
				const [level, ...rest] = node.c as [number, ...unknown[]];
				return { t: 'Header', c: [Math.min(level + 1, 6), ...rest] };
			})
		: document.blocks;
	return { ...document, meta: {}, blocks: mapNodes([...title, ...blocks], plainNode) };
}
