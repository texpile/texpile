// what a figure and a picture in the line draw alike: the picture, fitted to the column at the size written or dragged
import type { Node as PMNode } from 'prosemirror-model';
import type { ReplacedContent, StyleLook, VisualView } from '$lib/editor/canvas';
import { imagePluginKey } from '../imagepluginutils';
import type { ImagePluginSettings } from '../types';
import type { Picture } from './imagePicture';
import type { CanvasResize } from './imageResize';
import { commandSizeLook } from './commandSize';

// on white in dark mode, as a drawn figure is: a picture's ink is made for paper
const IMAGE_LOOK: StyleLook = { alignSelf: 'center', backgroundColor: 'light-dark(transparent, white)' };

export function imageSettingsOf(view: VisualView): ImagePluginSettings | null {
	const plugin = view.state.plugins.find((p) => p.spec.key === imagePluginKey);
	return (plugin?.spec as { settings?: ImagePluginSettings } | undefined)?.settings ?? null;
}

export function pictureContent(picture: Picture): ReplacedContent {
	return {
		intrinsic: () => (picture.state === 'ready' ? { width: picture.width, height: picture.height } : null),
		paint(ctx, box) {
			if (picture.state === 'ready') ctx.drawImage(picture.image, box.x, box.y, box.width, box.height);
		}
	};
}

/** P0's fit: the width written scaled to the column, else the command's own size, and never past it */
export function pictureLook(node: PMNode, settings: ImagePluginSettings): StyleLook {
	const width = Number(node.attrs.width) || 0;
	const height = Number(node.attrs.height) || 0;
	const written = Number(node.attrs.maxWidth) || 0;
	const base: StyleLook = { ...IMAGE_LOOK, maxWidth: '100%' };
	if (width && written && settings.scaleImage) return { ...base, width: `calc(100% * ${width / written})` };
	if (width) return { ...base, width: `${width}px` };
	const given = commandSizeLook(node.attrs.options);
	if (given) return { ...base, ...given };
	// without resizing (Markdown) the stylesheet's width: 100% drew every picture across the column
	if (!settings.enableResize) return { ...IMAGE_LOOK, width: '100%', maxWidth: '100%' };
	return height ? { ...base, height: `${height}px` } : base;
}

/** the size a drag draws the picture at until it lets go */
export function resizedLook(look: StyleLook, resize: CanvasResize): StyleLook {
	return {
		...look,
		...(resize.width === null ? {} : { width: `${resize.width}px` }),
		...(resize.height === null ? {} : { height: `${resize.height}px` })
	};
}
