// a graphic inside the text (an \includegraphics outside a figure, a Typst image in a line), drawn from its file
import { missingNote } from '$lib/editor/visual/missingNote';
import { faceElement, setLook, type ReplacedContent, type StyleLook } from '$lib/editor/canvas';
import { pictureAt, type Picture } from '$lib/editor/visual/extensions/image/canvas/imagePicture';
import { knownLocalImageUrl, localImageUrl } from '$lib/editor/visual/extensions/image/localImageUrl';
import type { ChipFace } from '../chipFace';

function pictureContent(picture: Picture, key: string): ReplacedContent {
	return {
		keys: [{ kind: 'bitmap', source: key }],
		intrinsic: () => (picture.state === 'ready' ? { width: picture.width, height: picture.height } : null),
		paint(ctx, box) {
			if (picture.state === 'ready') ctx.drawImage(picture.image, box.x, box.y, box.width, box.height);
		}
	};
}

/** size: what the command's own width= or height= gives it */
export function graphicFace(path: string, size: StyleLook | null = null): ChipFace {
	const key = `graphic\n${path}`;
	const picture = pictureAt(window, key, async () => knownLocalImageUrl(path) ?? (await localImageUrl(path)));
	if (picture.state === 'missing') {
		const note = faceElement('span', 'drawn-graphic-missing', missingNote(path));
		setLook(note, { color: 'var(--muted-text)' });
		return { dom: note, reads: [{ kind: 'bitmap', source: key }] };
	}
	const img = faceElement('img', 'drawn-graphic');
	img.setAttribute('alt', path);
	img.replaced = pictureContent(picture, key);
	setLook(img, { display: 'inline-block', maxWidth: '100%', verticalAlign: 'middle', ...(size ?? { maxHeight: '10em' }) });
	return { dom: img, reads: [{ kind: 'bitmap', source: key }] };
}
