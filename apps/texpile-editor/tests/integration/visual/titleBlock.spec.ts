import { expect, test } from '@playwright/test';
import { Disk } from '../driver/disk';
import { useTexpile } from '../driver/useTexpile';
import { VisualEditor } from '../driver/visualEditor';
import { inCanvas, settled } from '../canvas/canvasPage';

const AUTHOR = '%\n  Ada Lovelace \\\\\n  University of London\n  \\And\n  Alan Turing \\\\\n  University of Manchester\n';
const FILE = `\\documentclass{article}\n\\newcommand{\\And}{\\and}\n\\title{On Engines}\n\\author{${AUTHOR}}\n\\begin{document}\n\\maketitle\nWords.\n\\end{document}\n`;

const BARE = '\\documentclass{article}\n\\begin{document}\n\nA Paper\n\nFirst words.\n\\end{document}\n';

const texpile = useTexpile({ files: { 'authors.tex': FILE, 'bare.tex': BARE } });

// the title block's commands live in the preamble and show as blocks of the paper; a click opens the same panel as any drawn element
test('a drawn author block opens its LaTeX in the chip panel, and an edit there goes into the preamble', async () => {
	const { page, root } = texpile();
	const v = new VisualEditor(page, root);
	await v.open('authors.tex');
	const author = () =>
		v.evalView<number>(
			`let at = -1; view.state.doc.forEach((n, o) => { if (n.attrs.preamble != null && n.textContent.startsWith('\\\\author')) at = o; }); return at;`
		);
	await settled(page);
	const box = await inCanvas(
		page,
		({ probe }, at) => {
			const r = probe.rectOfNode(at)!;
			return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
		},
		await author()
	);
	const painted = () =>
		inCanvas(page, ({ probe }) =>
			probe
				.paintedLines()
				.lines.map((line) => line.text)
				.join('\n')
		);
	await expect.poll(painted).toContain('University of Manchester');
	await page.mouse.click((box.left + box.right) / 2, (box.top + box.bottom) / 2);
	const source = page.locator('.drawn-chip-panel .cm-content');
	await expect(source).toBeFocused();
	await expect(source).toContainText('\\author{%');
	// Enter keeps the indent of the line above
	await page.keyboard.type('\n\\And\nGrace Hopper');
	await expect.poll(painted).toContain('Grace Hopper');
	await expect
		.poll(() => new Disk(root).read('authors.tex'), { timeout: 10_000 })
		.toMatch(/\\title\{On Engines\}\n\\author\{%[^]* {2}\\And\n {2}Grace Hopper\n\s*\}\n\\begin\{document\}\n\\maketitle\nWords\./);
	await page.keyboard.press('Escape');
	await expect(page.locator('.drawn-chip-panel')).toHaveCount(0);
});

// the chip a title style made was left selected, so the name typed next replaced it with plain text
test('Author on an empty line opens its panel for the name, and Title on a line of words leaves the caret below', async () => {
	const { page, root } = texpile();
	const v = new VisualEditor(page, root);
	await v.open('bare.tex');
	const style = page.getByRole('button', { name: /^Standard/ }).first();
	await v.caretAtEndOf('A Paper');
	await style.click();
	await page.getByRole('menuitemradio', { name: 'Title', exact: true }).click();
	await expect.poll(() => v.evalView<boolean>('return view.hasFocus();')).toBe(true);
	await v.type('Z');
	await v.caretAfter('ZFirst words.');
	await v.press('Enter');
	await style.click();
	await page.getByRole('menuitemradio', { name: 'Author', exact: true }).click();
	await expect(page.locator('.drawn-chip-panel .cm-content')).toBeFocused();
	await page.keyboard.type('Ada Lovelace');
	await page.keyboard.press('Escape');
	await expect
		.poll(() => new Disk(root).read('bare.tex'), { timeout: 10_000 })
		.toMatch(/\\title\{A Paper\}\n\nZFirst words\.[^]*\\author\{Ada Lovelace\}/);
});
