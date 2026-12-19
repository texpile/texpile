import { describe, expect, it } from 'vitest';
import { readPicture } from '$lib/draw/cetz/source/picture';
import { cetzLanguage } from '$lib/draw/cetz/cetzLanguage';

const at = (body: string) => `#import "@preview/cetz:0.4.2"\n#cetz.canvas({\n  import cetz.draw: *\n  ${body}\n})`;

function edit(body: string, text: string) {
	const source = at(body);
	const st = readPicture(source)!.statements.find((s) => s.command === 'content')!;
	return { read: cetzLanguage.readText(source, st), written: cetzLanguage.writeText(source, st, text)?.split('\n')[3].trim() };
}

describe('the text of a CeTZ content written as an equation or a string', () => {
	it('reads and writes `$...$`, which takes brackets once it holds more than the equation', () => {
		expect(edit('content((1, 2), $ket(+i)$, anchor: "west")', '$ket(-i)$')).toEqual({
			read: '$ket(+i)$',
			written: 'content((1, 2), $ket(-i)$, anchor: "west")'
		});
		expect(edit('content((1, 2), $a, b$)', 'is $a, b$').written).toBe('content((1, 2), [is $a, b$])');
	});

	it('reads a string as its characters and writes the text as markup', () => {
		expect(edit('content((0, 0), "a_b \\"c\\"")', 'a_b "d"')).toEqual({
			read: 'a_b "c"',
			written: 'content((0, 0), [a\\_b "d"])'
		});
	});
});
