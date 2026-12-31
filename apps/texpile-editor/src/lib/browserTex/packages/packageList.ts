// TeX Live's own list of its packages (texlive.tlpdb), searched as text: it is 18 MB, and a compile asks for a few names
export type TexPackage = {
	name: string;
	archive: string;
	bytes: number;
	sha512: string;
	/** the font map files pdftex.map takes in */
	maps: string[];
};

// each names what the lines under it hold
const SECTION = /^(\w+files) /;

function field(entry: string, name: string): string {
	return new RegExp(`^${name} (.*)$`, 'm').exec(entry)?.[1] ?? '';
}

function packageOf(entry: string): TexPackage {
	const name = field(entry, 'name');
	return {
		name,
		archive: `${name}.r${field(entry, 'revision')}.tar.xz`,
		bytes: Number(field(entry, 'containersize')),
		sha512: field(entry, 'containerchecksum'),
		maps: [...entry.matchAll(/^execute add(?:Mixed)?Map (\S+)/gm)].map(([, map]) => map)
	};
}

export class PackageList {
	constructor(private readonly text: string) {}

	/** the package TeX would load the file from; latex-dev's copies are for testing the next LaTeX */
	holding(file: string): TexPackage | null {
		const line = `/${file}\n`;
		for (let at = this.text.indexOf(line); at >= 0; at = this.text.indexOf(line, at + 1)) {
			const path = this.text.slice(this.text.lastIndexOf('\n', at) + 1, at);
			if (!/^ (RELOC|texmf-dist)\//.test(path) || path.includes('/latex-dev/')) continue;
			const start = this.text.lastIndexOf('\n\n', at) + 2;
			const above = this.text.slice(start, at).split('\n').reverse();
			if (above.map((l) => SECTION.exec(l)?.[1]).find(Boolean) !== 'runfiles') continue;
			const end = this.text.indexOf('\n\n', at);
			return packageOf(this.text.slice(start, end < 0 ? undefined : end));
		}
		return null;
	}
}
