import { expect, it } from 'vitest';
import { Transform } from 'prosemirror-transform';
import { parseLatexFile, serializeLatexFile } from '$lib/workspace/latexRoundtrip';

const source =
	'\\begin{document}\nA plot \\includegraphics[width=2cm]{plot.png} in a sentence.\n\n\\includegraphics{wide.png}\n\n{\\centering\n\\includegraphics[width=0.3\\linewidth]{c.png}\\par}\n\\end{document}\n';

it('reads an \\includegraphics outside a figure as a picture in its paragraph, a centering group kept around it, and writes a resize as a share of the line', () => {
	const parsed = parseLatexFile(source);
	const pictures: number[] = [];
	parsed.doc.descendants((node, pos) => void (node.type.name === 'inline_image' && pictures.push(pos)));
	expect(pictures.map((pos) => parsed.doc.resolve(pos).parent.type.name)).toEqual(['paragraph', 'paragraph', 'paragraph']);
	expect(serializeLatexFile(parsed, parsed.doc)).toBe(source);
	const tr = new Transform(parsed.doc);
	tr.setNodeMarkup(pictures[1], undefined, { ...parsed.doc.nodeAt(pictures[1])!.attrs, width: 150, height: 75, maxWidth: 500 });
	tr.setNodeMarkup(pictures[2], undefined, { ...parsed.doc.nodeAt(pictures[2])!.attrs, width: 200, height: 100, maxWidth: 500 });
	const saved = serializeLatexFile(parsed, tr.doc);
	expect(saved).toContain('\\includegraphics[width=0.3\\linewidth]{wide.png}');
	expect(saved).toContain('{\\centering\n\\includegraphics[width=0.4\\linewidth]{c.png}\\par}');
});
