// A copied picture carries where its file is, so a paste into another file, folder or window can still find it
import type { EditorView } from 'prosemirror-view';
import { imagePluginKey } from '$lib/editor/visual/extensions/image/imagepluginutils';
import type { ImagePluginSettings } from '$lib/editor/visual/extensions/image/types';
import { isRemoteSrc } from '$lib/workspace/fileSystem';

const NODE_ATTRS = 'data-texpile-node';

let copying: ((src: string) => string[]) | null = null;

export function imageSettingsOf(view: EditorView): ImagePluginSettings | undefined {
	return imagePluginKey.get(view.state)?.spec.settings as ImagePluginSettings | undefined;
}

export function isAbsolutePath(path: string): boolean {
	return /^([\\/]|[A-Za-z]:[\\/])/.test(path);
}

function isFileSrc(src: string): boolean {
	return !!src && !isRemoteSrc(src) && !isAbsolutePath(src);
}

/** the copy `view` is serializing now reads its pictures' files from it, until `endImageCopy` */
export function beginImageCopy(view: EditorView): void {
	copying = imageSettingsOf(view)?.pathsOf ?? null;
}

export function endImageCopy(): void {
	copying = null;
}

/** where the copied picture `src` may be on disk; none outside a copy */
export function copiedImagePaths(src: string): string[] {
	return copying && isFileSrc(src) ? copying(src) : [];
}

export type CopiedImage = { element: Element; src: string; paths: string[] };

type CopiedNode = { type?: string; attrs?: Record<string, unknown>; paths?: string[] };

function copiedNodeOf(element: Element): CopiedNode | null {
	try {
		return JSON.parse(element.getAttribute(NODE_ATTRS) ?? '') as CopiedNode;
	} catch {
		return null;
	}
}

/** the pictures of a Texpile copy that say where their file is */
export function copiedImagesIn(body: ParentNode): CopiedImage[] {
	return [...body.querySelectorAll(`[${NODE_ATTRS}]`)].flatMap((element) => {
		const node = copiedNodeOf(element);
		const src = String(node?.attrs?.src ?? '');
		return node?.type === 'image' && node.paths?.length && isFileSrc(src) ? [{ element, src, paths: node.paths }] : [];
	});
}

/** the picture points at `src`, and no longer says where it came from */
export function setCopiedImageSrc(image: CopiedImage, src: string): void {
	const node = copiedNodeOf(image.element);
	// a path only, never a url such as javascript: (a drive letter is one character)
	if (!node || /^[a-z][a-z0-9+.-]+:/i.test(src)) return;
	delete node.paths;
	node.attrs = { ...node.attrs, src };
	image.element.setAttribute(NODE_ATTRS, JSON.stringify(node));
	if (image.element.hasAttribute('imageplugin-src')) image.element.setAttribute('imageplugin-src', src);
	if (image.element.tagName === 'IMG') image.element.setAttribute('src', src);
}

const SRC_START = '{("<';
const SRC_END = '})">';

/** `text` with each copied picture's src written as `moved` says, where it stands as a src: `{a.png}`, `"a.png"`, `(a.png)` */
export function textWithMovedSrcs(text: string, moved: ReadonlyMap<string, string>): string {
	let out = text;
	for (const [from, to] of moved) {
		if (from === to) continue;
		let at = out.indexOf(from);
		while (at >= 0) {
			const end = at + from.length;
			if (SRC_START.includes(out[at - 1] ?? '') && SRC_END.includes(out[end] ?? '')) {
				out = out.slice(0, at) + to + out.slice(end);
				at = out.indexOf(from, at + to.length);
			} else at = out.indexOf(from, end);
		}
	}
	return out;
}
