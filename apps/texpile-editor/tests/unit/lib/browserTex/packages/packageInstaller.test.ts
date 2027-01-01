import { it, expect } from 'vitest';
import { missingFiles } from '$lib/browserTex/packages/missingFiles';
import { PackageList } from '$lib/browserTex/packages/packageList';

const LIST = `name 00texlive.config
category TLCore

name aaa-doc
category Package
revision 1
docfiles size=1
 RELOC/doc/latex/aaa/FiraMono.sty

name fira
category Package
revision 77682
execute addMap fira.map
containersize 15533252
containerchecksum 4e5f
docfiles size=538
 RELOC/doc/fonts/fira/README details="Readme"
runfiles size=14277
 RELOC/fonts/opentype/public/fira/FiraMono-Regular.otf
 RELOC/tex/latex/fira/FiraMono.sty
`;

it('finds the package to download for a file a compile lacks, among the files TeX reads', () => {
	expect(new PackageList(LIST).holding('FiraMono.sty')).toEqual({
		name: 'fira',
		archive: 'fira.r77682.tar.xz',
		bytes: 15533252,
		sha512: '4e5f',
		maps: ['fira.map']
	});
	expect(new PackageList(LIST).holding('nothing.sty')).toBeNull();
});

it("reads the missing files from the log, leaving out the writer's own chapters and pictures", () => {
	const log = [
		"! LaTeX Error: File `FiraMono.sty' not found.",
		"! LaTeX Error: File `chapter1.tex' not found.",
		"! LaTeX Error: File `logo' not found.",
		"! Package babel Error: Unknown option 'ngerman'.",
		"! Package babel Error: Unknown option 'russian'.",
		"! Package fontenc Error: Encoding file `t2aenc.def' not found.",
		"! Package tikz Error: I did not find the tikz library 'tikzmark'. I looked for ",
		'files named tikzlibrarytikzmark.code.tex',
		"! I can't find file `simplekv.tex'.",
		"! I can't find file `chapter2'.",
		'!pdfTeX error: /bin/busytex (file cmbrmi10): Font cmbrmi10 at 600 not found',
		'! Font T1/x/m/n/10=FiraMono-tosf-t1 at 10.0pt not loadable: Metric (TFM) file not fo',
		'! Package fontspec Error: The font "FandolSong-Regular" cannot be found; this m',
		'! Package fontspec Error: The font "EB Garamond" cannot be found; this may be b'
	].join('\n');
	expect(missingFiles(log, ['\\input chapter2 '])).toEqual([
		['FiraMono.sty'],
		['ngerman.ldf'],
		['russianb.ldf'],
		['t2aenc.def'],
		['tikzlibrarytikzmark.code.tex'],
		['simplekv.tex'],
		['cmbrmi10.pfb'],
		['FiraMono-tosf-t1.tfm'],
		['FandolSong-Regular', 'FandolSong-Regular.otf', 'FandolSong-Regular.ttf'],
		['EB Garamond', 'EB Garamond.otf', 'EB Garamond.ttf', 'EBGaramond-Regular.otf', 'EBGaramond-Regular.ttf']
	]);
});
