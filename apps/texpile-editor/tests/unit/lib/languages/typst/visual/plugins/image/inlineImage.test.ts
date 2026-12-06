import { expect, it } from 'vitest';
import { parseTypstFile, serializeTypstFile } from '$lib/languages/typst/visual/roundtrip';

const META = { preamble: '', postamble: '', hadDocumentEnv: false };

it('keeps a picture alone as #image and boxes it once words join it', () => {
	const src = '#image("a.png", width: 50%)\n\nWords #box(image("b.png", height: 1em)) here.\n';
	const { doc } = parseTypstFile(src);
	const line = doc.child(0);
	expect(line.child(0).type.name).toBe('inline_image');
	expect(serializeTypstFile(META, doc)).toBe(src);
	const typed = doc.copy(doc.content.replaceChild(0, line.copy(line.content.addToEnd(doc.type.schema.text(' and words')))));
	expect(serializeTypstFile(META, typed)).toBe(
		'#box(image("a.png", width: 50%)) and words\n\nWords #box(image("b.png", height: 1em)) here.\n'
	);
});
