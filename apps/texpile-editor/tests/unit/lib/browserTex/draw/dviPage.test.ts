import { expect, it } from 'vitest';
import { ByteReader, runDvi, type DviEvent } from '$lib/browserTex/draw/dviPage';

it('places glyphs, specials and rules as TeX moved between them', () => {
	const events: DviEvent[] = [];
	const special = [...'tc:q'].map((c) => c.charCodeAt(0));
	// push, right 256, down 16, 'A', special, pop, a rule 2 high and 3 wide at the start, then a page's end hides the last 'B'
	const page = [141, 144, 1, 0, 157, 16, 65, 239, special.length, ...special, 142, 137, 0, 0, 0, 2, 0, 0, 0, 3, 140, 66];
	runDvi(new ByteReader(Uint8Array.from(page)), {
		length: (raw) => raw,
		font: 7,
		start: { h: 0, v: 0 },
		defineFont: () => {},
		setGlyph(font, code, x, y) {
			events.push({ kind: 'glyph', font, code, x, y });
			return 10;
		},
		emit: (event) => events.push(event)
	});
	expect(events).toEqual([
		{ kind: 'glyph', font: 7, code: 65, x: 256, y: 16 },
		{ kind: 'special', x: 266, y: 16, text: 'tc:q' },
		{ kind: 'rule', x: 0, y: 0, width: 3, height: 2 }
	]);
});
