import { it, expect } from 'vitest';
import { SyncTexData } from '$lib/browserTex/syncTexData';

// a row's first marks carry the line its paragraph ended at (4 here), and line 9 shipped the page
const SYNCTEX = `SyncTeX Version:1
Input:1:/project/./paper.tex
Input:2:/texlive/texmf-dist/tex/latex/base/article.cls
Content:
{1
[1,9:4736286,49328947:30785865,44592661,0
[1,9:4736286,47362867:30785865,42626581,0
(1,4:4736286,8334212:30785865,773718,220265
x1,4:5000000,8334212
k1,2:12483327,8334212:209157
x1,3:20000000,8334212
g1,4:35522151,8334212
)
(1,7:4736286,10328144:30785865,642250,275254
x1,7:16051595,10328144
)
]
]
}1
`;

it('finds the row a line prints in and the line behind a click, past the paragraph-end marks', () => {
	const data = new SyncTexData(SYNCTEX, '/project');
	expect(data.inverse(1, 80, 125)).toEqual({ file: 'paper.tex', line: 2 });
	expect(data.inverse(1, 300, 125)).toEqual({ file: 'paper.tex', line: 3 });
	const box = data.forward('paper.tex', 5)!;
	expect([box.page, Math.round(box.x), Math.round(box.y), Math.round(box.w)]).toEqual([1, 72, 161, 468]);
	expect(data.forward('other.tex', 5)).toBeNull();
});

it("adds the offset in the header, which XeTeX's points leave out", () => {
	const data = new SyncTexData(SYNCTEX.replace('Content:', 'X Offset:4736287\nY Offset:4736287\nContent:'), '/project');
	const box = data.forward('paper.tex', 5)!;
	expect([Math.round(box.x), Math.round(box.y)]).toEqual([144, 233]);
});
