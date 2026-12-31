import { expect, it } from 'vitest';
import { maskTypst } from '$lib/editor/spellcheck/languages/typstMask';
import { typstTreeOf } from '$lib/languages/typst/syntax/typstTrees';

it('keeps the prose of Typst source, that in code included, and no code', async () => {
	const src = `#set text(lang: "it")
= Titolo <sec:uno>
L'acqua *calda* di @bianchi, vedi \`codice\` e http://sito.it
#{
  pagebreak(weak: true)
  [dentro]
}
#if true [
  #block(width: 100%)[ciao]
]
#for i in (1, 2) { text(fill: red)[voce] }
#let nota(corpo) = [Nota: #corpo]
$ x "testo" $
#figure(image("a.png"), caption: [Una figura]) // commento`;
	const masked = maskTypst(src, await typstTreeOf(src));
	expect(masked).toHaveLength(src.length);
	expect(masked.split(/\s+/).filter(Boolean)).toEqual("Titolo L'acqua calda di , vedi e dentro ciao voce Nota: Una figura".split(' '));
	expect(masked.indexOf('ciao')).toBe(src.indexOf('ciao'));
});
