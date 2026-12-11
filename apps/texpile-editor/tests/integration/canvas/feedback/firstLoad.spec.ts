// the caret and its paragraph after a reload of a long file
import { expect, test, type Page } from '@playwright/test';
import { useTexpile } from '../../driver/useTexpile';
import { VisualEditor } from '../../driver/visualEditor';
import { inCanvas, settled } from '../canvasPage';

// Dutch: the fixture opens in German and English, so these patterns load with this file
const words = [
	'De arbeidsongeschiktheidsverzekering van de ziektekostenverzekeringsmaatschappij',
	'besprak de kindercarnavalsoptochtvoorbereidingswerkzaamheden en de vervoersbewijzen, terwijl',
	'wetenschappers de snelheidsbeperkingen en de verantwoordelijkheidsverdeling onderzochten.'
];
const paragraph = (i: number) =>
	`${words.slice(0, 1 + (i % 3)).join(' ')} Alinea ${i} met $a_${i}^2 + b^2$. ${'Er volgen nog meer zinnen. '.repeat(i % 7)}`;
const body = Array.from({ length: 240 }, (_, i) => (i % 25 === 0 ? `\\section{Hoofdstuk ${i / 25}}\n\n` : '') + paragraph(i)).join('\n\n');
const preamble =
	'\\documentclass{article}\n\\usepackage[dutch]{babel}\n\\usepackage{amssymb}\n' +
	'\\title{Over $\\mathbb{Z}_p$-uitbreidingen en $\\sum_{n\\ge 1} n^{-s}$}\n\\author{Iemand}\n';
const long = `${preamble}\\begin{document}\n\n\\maketitle\n\n${body}\n\n\\end{document}\n`;
const files = { 'long.tex': long };
/** scrolls to the middle of the file and clicks there; the number of the paragraph the caret went into */
async function clickMidFile(page: Page): Promise<string> {
	const caret = await inCanvas(page, ({ view, probe }) => {
		const { scroller } = view.canvas;
		scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) / 2;
		return probe.settle().then(() => {
			const box = scroller.getBoundingClientRect();
			return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		});
	});
	await page.mouse.click(caret.x, caret.y);
	await settled(page);
	return caretParagraph(page);
}

function caretParagraph(page: Page): Promise<string> {
	return inCanvas(page, ({ view }) => view.state.selection.$head.parent.textContent.match(/Alinea (\d+)/)?.[1] ?? '');
}

test.describe('a reload', () => {
	const texpile = useTexpile({ files });

	test('the caret and its paragraph come back after a reload', async () => {
		const visual = new VisualEditor(texpile().page, texpile().root);
		const { page } = visual;
		await visual.open('long.tex');
		await settled(page);
		const paragraphNumber = await clickMidFile(page);
		expect(paragraphNumber, 'the caret is in a numbered paragraph').not.toBe('');
		await page.reload();
		await expect.poll(() => caretParagraph(page).catch(() => 'not mounted'), { timeout: 60_000 }).toBe(paragraphNumber);
		await settled(page);
		const shown = await inCanvas(page, ({ probe, view }) => {
			const pane = view.canvas.scroller.getBoundingClientRect();
			const caret = probe.carets().find((drawn) => drawn.kind === 'local' || drawn.kind === 'blur');
			return !!caret && caret.rect.top >= pane.top && caret.rect.bottom <= pane.bottom;
		});
		expect(shown, 'the caret is drawn on screen').toBe(true);
	});
});
