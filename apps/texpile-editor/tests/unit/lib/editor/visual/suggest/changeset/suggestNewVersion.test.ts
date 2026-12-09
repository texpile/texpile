import { expect, it } from 'vitest';
import { Transform } from 'prosemirror-transform';
import { schema } from '$lib/languages/latex/schema/latexPMSchema';
import { parseLatexFile } from '$lib/workspace/latexRoundtrip';
import { adoptParse } from '$lib/editor/visual/parseOrigins';
import { writeVisualFile } from '$lib/workspace/suggestions/visualWrite';

it('writes two paragraphs a deletion joins as one, on the file lines and with the map on its bytes', () => {
	const file = parseLatexFile('\\begin{document}\nFirst words here.\n\nSecond words here\nand a second line.\n\nThird.\n\\end{document}\n');
	adoptParse(file.doc, file.origins);
	const first = file.doc.child(0);
	const removed = schema.marks.suggest_removed.create({ id: 'j' });
	const tr = new Transform(file.doc)
		.addMark(1 + 'First words'.length, first.nodeSize - 1, removed)
		.addMark(first.nodeSize + 1, first.nodeSize + 2, removed)
		.setNodeMarkup(0, undefined, { ...first.attrs, suggest: { joined: 'j' } });
	const written = writeVisualFile('tex', file, tr.doc);
	expect(written.text).toBe('\\begin{document}\nFirst wordsecond words here\nand a second line.\n\nThird.\n\\end{document}\n');
	const third = written.map.blocks.at(-1)!;
	expect(written.text.slice(third.srcFrom, third.srcTo)).toBe('Third.');
});
