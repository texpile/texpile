// an \includegraphics outside a figure, drawn as LaTeX sets it: a box in the line standing on the baseline
import type { Node as PMNode } from 'prosemirror-model';
import type { CanvasNodeViewConstructor, StyleLook } from '$lib/editor/canvas';
import { setLook } from '$lib/editor/canvas';
import { m } from '$lib/paraglide/messages';
import type { ImagePluginSettings } from '../types';
import { cropAt, CROP_KEY } from './imageCrop';
import { imageActions, imageOverlays } from './imageOverlays';
import { pictureFor, pictureKey } from './imagePicture';
import { RESIZE_KEY, resizeAt } from './imageResize';
import { imageSettingsOf, pictureContent, pictureLook, resizedLook } from './pictureLooks';
import { watchPictureFiles } from './pictureFileWatch';

const IN_LINE_LOOK: StyleLook = { display: 'inline-block', verticalAlign: 'baseline' };
const CROP_SLOT_LOOK: StyleLook = { display: 'inline-block', width: '100%' };
const MISSING_LOOK: StyleLook = { color: 'var(--muted-text)' };
// `{\centering \includegraphics{...}\par}` sets the picture on a line of its own
const CENTERED_LOOK: StyleLook = { display: 'block', textAlign: 'center' };

function drawnWith(node: PMNode, settings: ImagePluginSettings): string {
	const { width, height, maxWidth, options, before } = node.attrs;
	return JSON.stringify([pictureKey(node, settings.cropFormat), width, height, maxWidth, options, before]);
}

export function inlineImageView(...[node, view, getPos]: Parameters<CanvasNodeViewConstructor>): ReturnType<CanvasNodeViewConstructor> {
	const settings = imageSettingsOf(view);
	const { el, read } = view.canvas.build;
	if (!settings) return { dom: el('span', 'inline-image') };
	const win = view.dom.ownerDocument.defaultView!;
	watchPictureFiles(win);
	const picture = read({ kind: 'bitmap', source: pictureKey(node, settings.cropFormat) }, () => pictureFor(win, settings, node));
	const crop = read(CROP_KEY, () => cropAt(view, getPos()));
	const parts = { view, getPos, node, settings, picture, crop };
	const drawn = drawnWith(node, settings);
	const own = { update: (next: PMNode) => next.type === node.type && drawnWith(next, settings) === drawn, overlays: imageOverlays(parts) };
	if (crop) {
		const slot = el('span', 'inline-image image-crop-slot');
		slot.anchor = 'crop';
		setLook(slot, { ...CROP_SLOT_LOOK, height: `${crop.height}px` });
		return { dom: slot, ...own };
	}
	if (picture.state === 'missing') {
		const note = el('span', 'inline-image image-missing', m.image_missing_note({ path: String(node.attrs.src) }));
		setLook(note, MISSING_LOOK);
		return { dom: note, ...own };
	}
	const image = el('img', 'inline-image imagePluginImg');
	image.replaced = pictureContent(picture);
	image.anchor = 'picture';
	image.on.dblclick = () => {
		const [cropAction] = imageActions(parts);
		cropAction?.run();
		return !!cropAction;
	};
	const resize = read(RESIZE_KEY, () => resizeAt(view, getPos()));
	const look = { ...pictureLook(node, settings), ...IN_LINE_LOOK };
	setLook(image, resize ? resizedLook(look, resize) : look);
	if (!/\\centering\b/.test(String(node.attrs.before ?? ''))) return { dom: image, ...own, actions: () => imageActions(parts) };
	const line = el('div', 'inline-image-centered');
	setLook(line, CENTERED_LOOK);
	line.appendChild(image);
	return { dom: line, ...own, actions: () => imageActions(parts) };
}
