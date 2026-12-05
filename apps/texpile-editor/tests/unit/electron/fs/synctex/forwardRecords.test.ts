import { describe, expect, it } from 'vitest';
import { dropShippedPages, parseRecords, pickForwardTarget } from '../../../../../../../electron/src/fs/synctex/forwardRecords';

const record = (page: number, x: number, y: number, h: number, v: number, W: number, H: number) =>
	`Output:a.pdf\nPage:${page}\nx:${x}\ny:${y}\nh:${h}\nv:${v}\nW:${W}\nH:${H}\nbefore:\noffset:0\nmiddle:\nafter:\n`;

describe('forward SyncTeX records', () => {
	// pdflatex, a one-line paragraph typeset over three lines: synctex lists the last line first
	it('covers every line of the paragraph, whatever order synctex lists them in', () => {
		const out =
			'SyncTeX result begin\n' +
			record(3, 83.5, 377.6, 72, 379.7, 468, 9.7) +
			record(3, 72, 350.5, 72, 353.2, 468, 16.3) +
			record(3, 84.4, 391.1, 72, 393.3, 468, 9.7) +
			'SyncTeX result end\n';
		const target = pickForwardTarget(dropShippedPages(parseRecords(out)), 0);
		expect(target).toMatchObject({ page: 3, h: 72, W: 468 });
		expect(target!.v - target!.H).toBeCloseTo(336.9, 1);
		expect(target!.v).toBeCloseTo(393.3, 1);
	});

	// `\paragraph{Setting.}` read when page 1 filled: its records are that page's footer, origin and header
	it('leaves out the page a line shipped', () => {
		const out =
			record(1, 72, 749.9, 72, 749.9, 468, 7) +
			record(1, 72, 72, 72, 72, 0, 0) +
			record(1, 0, 0, 72, 72, 0, 0) +
			record(1, 72, 47.1, 72, 47.1, 468, 0) +
			record(2, 81.7, 138.9, 72, 141, 468, 9.7);
		expect(pickForwardTarget(dropShippedPages(parseRecords(out)), 0)).toMatchObject({ page: 2, v: 141 });
		expect(dropShippedPages(parseRecords(out.split('Output:a.pdf\nPage:2')[0]))).toEqual([]);
	});
});
