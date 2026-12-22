// "Figure 1: " before every caption. Pandoc numbers only the figures that have a label, so a \ref after one without
// prints a number LaTeX does not
import { nodesOf, type PandocAttr, type PandocDocument, type PandocNode } from './pandocTree';

const CHAPTER_CLASS = /^[^%\n]*\\documentclass\s*(?:\[[^\]]*\])?\s*\{(?:book|report|memoir|scrbook|scrreprt|amsbook)\}/m;

type Caption = [unknown, PandocNode[]];

function captionOf(float: PandocNode): Caption {
	return (float.c as unknown[])[1] as Caption;
}

function idOf(node: PandocNode): string {
	return (node.c as [PandocAttr])[0][0];
}

function writeNumber(float: PandocNode, name: string, number: string): void {
	const first = captionOf(float)[1][0];
	if (first.t !== 'Plain' && first.t !== 'Para') return;
	(first.c as PandocNode[]).unshift({ t: 'Str', c: `${name}\u00a0${number}:` }, { t: 'Space' });
}

export function numbersByChapter(latex: string): boolean {
	return CHAPTER_CLASS.test(latex);
}

export function numberFloats(document: PandocDocument, byChapter: boolean): void {
	const numbers = new Map<string, string>();
	const counts = { Figure: 0, Table: 0 };
	let chapter = 0;

	function numberFloat(float: PandocNode, name: 'Figure' | 'Table', id: string): void {
		if (!captionOf(float)[1].length) return;
		const number = `${chapter ? `${chapter}.` : ''}${++counts[name]}`;
		writeNumber(float, name, number);
		if (id) numbers.set(id, number);
		nodesOf((float.c as unknown[]).slice(2), 'Figure').forEach((part, i) => {
			if (idOf(part)) numbers.set(idOf(part), `${number}${String.fromCharCode(97 + i)}`);
		});
	}

	function visit(blocks: PandocNode[], around = ''): void {
		for (const block of blocks) {
			if (block.t === 'Header') {
				const [level, attr] = block.c as [number, PandocAttr];
				if (!byChapter || level !== 1 || attr[1].includes('unnumbered')) continue;
				chapter++;
				counts.Figure = counts.Table = 0;
			} else if (block.t === 'Figure' || block.t === 'Table') numberFloat(block, block.t, idOf(block) || around);
			// a table's label sits on the block around it
			else if (block.t === 'Div') visit((block.c as [PandocAttr, PandocNode[]])[1], idOf(block));
		}
	}

	visit(document.blocks);
	for (const link of nodesOf(document.blocks, 'Link')) {
		const parts = link.c as [PandocAttr, PandocNode[], unknown];
		const attributes = new Map(parts[0][2]);
		const number = numbers.get(attributes.get('reference') ?? '');
		if (number && /^ref(?:\+label)?$/.test(attributes.get('reference-type') ?? '')) parts[1] = [{ t: 'Str', c: number }];
	}
}
