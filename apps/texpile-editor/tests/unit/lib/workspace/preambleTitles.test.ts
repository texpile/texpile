import { describe, expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { parsedPackages } from '$lib/languages/latex/intellisense/packages/loadedPackages';
import { packageTableOf } from '$lib/languages/latex/parser/signatures/packageTable';
import { schema } from '$lib/languages/latex/schema/latexPMSchema';
import { parseLatexFile, serializeLatexFile, serializeLatexFileDetailed } from '$lib/workspace/latexRoundtrip';
import { pmToSource } from '$lib/editor/visual/sourceSpans';
import { isPreambleTitle, metaWithPreamble } from '$lib/workspace/preambleTitles';

const preamble = String.raw`\documentclass{revtex4-1}
% \affiliation{Not this one}
\newcommand{\setup}{\email{hidden@example.org}}
\title[Short]{A \textbf{rich} title}
\author{Ada}
\usepackage{amsmath}
\affiliation{Engines,
  London}
\email[Mail]{ada@example.org}
\begin{document}`;
const file = `${preamble}\n\nWords.\n\n\\end{document}\n`;

async function parsed() {
	return parseLatexFile(file, '', undefined, packageTableOf(await parsedPackages(preamble)));
}

function titlesOf(doc: Node): string[] {
	const out: string[] = [];
	doc.forEach((child) => isPreambleTitle(child) && out.push(child.textContent));
	return out;
}

function withTitle(doc: Node, i: number, text: string | null): Node {
	const kids: Node[] = [];
	let k = 0;
	doc.forEach((child) => {
		if (!isPreambleTitle(child) || k++ !== i) return void kids.push(child);
		if (text !== null) kids.push(child.type.create(child.attrs, text ? schema.text(text) : null));
	});
	return doc.type.create(doc.attrs, kids);
}

describe('the title commands in a preamble', () => {
	it('are blocks at the top of the document, in order, and none from a comment or a definition', async () => {
		const p = await parsed();
		expect(titlesOf(p.doc)).toEqual([
			'\\title[Short]{A \\textbf{rich} title}',
			'\\author{Ada}',
			'\\affiliation{Engines,\n  London}',
			'\\email[Mail]{ada@example.org}'
		]);
		expect(p.doc.child(4).textContent).toBe('Words.');
		expect(serializeLatexFile(p, p.doc)).toBe(file);
	});

	it('map the words of the body and of an edited command to their bytes', async () => {
		const p = await parsed();
		const edited = withTitle(p.doc, 1, '\\author{Ada Lovelace}');
		const { text, map } = serializeLatexFileDetailed(p, edited);
		const at = (word: string) => {
			let pos = -1;
			edited.descendants((n, offset) => void (pos < 0 && n.isText && n.text!.includes(word) && (pos = offset + n.text!.indexOf(word))));
			return pmToSource(map.leaves, pos, 1)!;
		};
		expect(text.slice(at('Lovelace'), at('Lovelace') + 8)).toBe('Lovelace');
		expect(text.slice(at('Words'), at('Words') + 6)).toBe('Words.');
	});

	it('write an edit to one command in its place and leave every other byte as written', async () => {
		const p = await parsed();
		expect(serializeLatexFile(p, withTitle(p.doc, 2, '\\affiliation{Analytical Engines}'))).toBe(
			file.replace('\\affiliation{Engines,\n  London}', '\\affiliation{Analytical Engines}')
		);
		// typed into the panel one key at a time, `\And` ends in `\` for a moment, which reads as escaping the closing brace
		expect(serializeLatexFile(p, withTitle(p.doc, 2, '\\affiliation{Engines \\}'))).toBe(
			file.replace('\\affiliation{Engines,\n  London}', '\\affiliation{Engines \\}')
		);
	});

	it('take their command and its line out of the preamble when deleted', async () => {
		const p = await parsed();
		expect(serializeLatexFile(p, withTitle(p.doc, 1, null))).toBe(file.replace('\\author{Ada}\n', ''));
		expect(serializeLatexFile(p, withTitle(p.doc, 3, null))).toBe(file.replace('\\email[Mail]{ada@example.org}\n', ''));
	});

	it('keep their places when a package goes into the preamble around them', async () => {
		const p = await parsed();
		const table = packageTableOf(await parsedPackages(preamble));
		const doc = withTitle(p.doc, 1, null);
		const written = serializeLatexFile(p, doc);
		const edited = written.replace('\\usepackage{amsmath}', '\\usepackage{amsmath}\n\\usepackage{booktabs}');
		const next = metaWithPreamble(p, edited.slice(0, edited.indexOf('\\begin{document}') + 16), doc, table)!;
		expect(serializeLatexFile(next, withTitle(doc, 1, '\\affiliation{Paris}'))).toBe(
			edited.replace('\\affiliation{Engines,\n  London}', '\\affiliation{Paris}')
		);
	});
});
