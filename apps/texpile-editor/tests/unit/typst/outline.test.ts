// The source-mode outline of a .typ: the headings a reader would list, where they start.
import { describe, expect, it } from 'vitest';
import { typstSourceOutline } from '$lib/languages/typst/outline';

describe('typstSourceOutline', () => {
	it('lists headings with their level and offset', async () => {
		const src = '= Introduction\nText.\n\n== Background <bg>\n\n=== Details\n';
		expect(await typstSourceOutline(src)).toEqual([
			{ level: 1, text: 'Introduction', pos: 0 },
			{ level: 2, text: 'Background', pos: src.indexOf('== Background') },
			{ level: 3, text: 'Details', pos: src.indexOf('=== Details') }
		]);
	});

	it('shows the words of a heading, not its markup', async () => {
		const items = await typstSourceOutline('= *Bold* and _em_ with #smallcaps[Caps] and $x^2$ \\#1\n');
		expect(items[0].text).toBe('Bold and em with Caps and $x^2$ #1');
	});

	it('finds headings inside content blocks', async () => {
		expect((await typstSourceOutline('#block[\n  = Inside\n]\n')).map((i) => i.text)).toEqual(['Inside']);
	});

	it('ignores `=` in raw text, strings and comments', async () => {
		const src = '```\n= not a heading\n```\n#let s = "= nor this"\n// = nor this\n= Real\n';
		expect((await typstSourceOutline(src)).map((i) => i.text)).toEqual(['Real']);
	});

	it('lists a figure and a table with their captions, a table by what the figure holds or by its kind', async () => {
		const src =
			'= Results\n\n#figure(\n  image("a.png"),\n  caption: [A *bold* picture],\n) <pic>\n\n#figure(table(columns: 2, [a], [b]), caption: [Accuracy])\n\n#figure(rect(), kind: table)\n\n#heading(level: 2, numbering: none)[Called]\n';
		expect((await typstSourceOutline(src)).map((i) => `${i.kind ?? 'heading'}: ${i.text}`)).toEqual([
			'heading: Results',
			'figure: A bold picture',
			'table: Accuracy',
			'table: ',
			'heading: Called'
		]);
	});

	it('nests a figure under the section it is in', async () => {
		const src = '= Notes\n== Water\n#figure(rect(), caption: [Pic])\n== Results\n';
		expect((await typstSourceOutline(src)).map((i) => i.level)).toEqual([1, 2, 3, 2]);
	});

	it('is empty for a document without headings', async () => {
		expect(await typstSourceOutline('Just a paragraph.\n')).toEqual([]);
	});
});
