// The pictures of a document pandoc has read, and what each becomes in the new file
import * as fs from 'node:fs';
import * as path from 'node:path';
import { nodesOf, type PandocAttr } from './pandocTree';

type Image = { t: 'Image'; c: [PandocAttr, unknown, [string, string]] };

export type PictureToDraw = { kind: 'pdf' | 'svg'; path?: string; dataUri?: string };
/** null when it could not be drawn */
export type DrawnPicture = { png: Uint8Array; widthPt: number } | null;
export type PictureFile = { name: string; bytes: Buffer };

const EXTENSIONS = ['', '.pdf', '.png', '.jpg', '.jpeg', '.svg', '.eps'];
const DATA_URI = /^data:image\/([\w+]+)[^,]*;base64,/;

function findPicture(source: string, folders: string[]): string | null {
	for (const folder of folders)
		for (const extension of EXTENSIONS) {
			const file = path.resolve(folder, source + extension);
			if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return file;
		}
	return null;
}

/** 0.5\linewidth is not a width outside TeX */
function percentWidth(attributes: [string, string][]): void {
	for (const attribute of attributes) {
		const share = /^(\d*\.?\d*)\\(?:line|text|column)width$/.exec(attribute[1].trim());
		if (share) attribute[1] = `${Math.round((share[1] ? Number(share[1]) : 1) * 100)}%`;
	}
}

/** points every picture at its file, from `base`; returns the ones to draw, with the images they stand for in the same order */
export function pointPictures(
	document: unknown,
	base: string,
	folders: string[],
	draws: string[]
): { toDraw: PictureToDraw[]; images: Image[] } {
	const toDraw: PictureToDraw[] = [];
	const images: Image[] = [];
	for (const image of nodesOf(document, 'Image') as Image[]) {
		percentWidth(image.c[0][2]);
		const source = image.c[2][0];
		if (/^https?:/i.test(source)) continue;
		if (source.startsWith('data:')) {
			if (!source.startsWith('data:image/svg+xml') || !draws.includes('svg')) continue;
			toDraw.push({ kind: 'svg', dataUri: source });
			images.push(image);
			continue;
		}
		const file = findPicture(source, folders);
		if (!file) continue;
		// forward slashes, which pandoc and every format read the same on every system
		image.c[2][0] = path.relative(base, file).split(path.sep).join('/');
		const kind = path.extname(file).slice(1).toLowerCase();
		if ((kind !== 'pdf' && kind !== 'svg') || !draws.includes(kind)) continue;
		toDraw.push({ kind, path: file });
		images.push(image);
	}
	return { toDraw, images };
}

export function placeDrawn(images: Image[], drawn: DrawnPicture[]): void {
	images.forEach((image, i) => {
		const picture = drawn[i];
		if (!picture) return;
		image.c[2][0] = `data:image/png;base64,${Buffer.from(picture.png).toString('base64')}`;
		const attributes = image.c[0][2];
		if (!attributes.some(([name]) => name === 'width' || name === 'height')) attributes.push(['width', `${picture.widthPt.toFixed(1)}pt`]);
	});
}

export function holdsPictures(document: unknown): boolean {
	return (nodesOf(document, 'Image') as Image[]).some((image) => DATA_URI.test(image.c[2][0]));
}

/** the pictures held in the document as files of `folder`, for a format that links to them */
export function takeOutPictures(document: unknown, folder: string): PictureFile[] {
	const files: PictureFile[] = [];
	for (const image of nodesOf(document, 'Image') as Image[]) {
		const source = image.c[2][0];
		const type = DATA_URI.exec(source);
		if (!type) continue;
		const extension = type[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg');
		const name = `picture-${files.length + 1}.${extension}`;
		files.push({ name, bytes: Buffer.from(source.slice(type[0].length), 'base64') });
		image.c[2][0] = `${folder}/${name}`;
	}
	return files;
}
