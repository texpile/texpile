// A copied picture pasted where its src no longer reaches its file: pointed at again inside the same folder, copied
// into the file's images folder from another folder or window
import type { EditorView } from 'prosemirror-view';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { fileService } from '$lib/files/service/fileService';
import { extUri } from '$lib/files/identity/extUri';
import { fileUriOf, isFileInside, pathBelow } from '$lib/files/identity/fileUris';
import { basename, joinPath } from '$lib/workspace/fileSystem';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { editorGraphicDirs } from '$lib/editor/visual/fileAccess';
import { graphicExtensionsFor } from '$lib/languages/latex/knowledge/registries/graphicExtensions';
import { compileEngine } from '$lib/languages/latex/intellisense/packages/loadedPackages';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import type { PasteDialect } from '../pastedImages';
import { copiedImagesIn, imageSettingsOf, isAbsolutePath, setCopiedImageSrc, type CopiedImage } from './copiedImagePaths';

/** `dir` is the folder the file writes a relative src from */
export type ImagePasteTarget = { dir: string; root: string | null; dialect: PasteDialect };

export type MovedImages = { html: string; moved: Map<string, string>; missing: string[] };

// a guest's paths are the session's, written with its root in front or without
function inSession(path: string, root: string | null): string {
	if (!root || isAbsolutePath(root) || isAbsolutePath(path)) return path;
	const unified = path.replace(/\\/g, '/');
	return unified === root ? '' : unified.startsWith(`${root}/`) ? unified.slice(root.length + 1) : unified;
}

export function imagePasteTarget(dir: string | null | undefined, dialect: PasteDialect): ImagePasteTarget | null {
	const root = workspaceRoot.current;
	return dir === null || dir === undefined || collabHost.readOnly ? null : { dir: inSession(dir, root), root, dialect };
}

export function viewImagePasteTarget(view: EditorView, dialect: PasteDialect): ImagePasteTarget | null {
	return imagePasteTarget(imageSettingsOf(view)?.imageDir?.(), dialect);
}

function inProject(target: ImagePasteTarget, path: string): boolean {
	if (!isAbsolutePath(path)) return !isAbsolutePath(target.dir);
	return !!target.root && isAbsolutePath(target.root) && isFileInside(target.root, path);
}

// LaTeX looks for a picture beside the file, at the root and in \graphicspath; Typst and Markdown beside the file
function srcIn(target: ImagePasteTarget, path: string): string {
	const dirs = target.dialect === 'latex' ? [target.dir, ...editorGraphicDirs().map((dir) => inSession(dir, target.root))] : [target.dir];
	for (const dir of dirs) {
		const below = pathBelow(dir, path);
		if (below) return below;
	}
	return extUri.relativePath(fileUriOf(target.dir), fileUriOf(path)) ?? path;
}

function shownPath(target: ImagePasteTarget, image: CopiedImage): string {
	return inSession(image.paths[0], target.root);
}

function staysPut(target: ImagePasteTarget, image: CopiedImage): boolean {
	return inProject(target, shownPath(target, image)) && srcIn(target, shownPath(target, image)) === image.src;
}

function bodyOf(html: string): HTMLElement {
	return new DOMParser().parseFromString(html, 'text/html').body;
}

/** whether pasting `html` at `target` writes a copied picture's src differently, or has to bring its file along */
export function movesImages(html: string, target: ImagePasteTarget): boolean {
	return copiedImagesIn(bodyOf(html)).some((image) => !staysPut(target, image));
}

/** `html` with the pictures that stay in their folder pointed at from `target` at once; a drop has no time to look */
export function imagesMovedNow(html: string, target: ImagePasteTarget): string {
	const body = bodyOf(html);
	const images = copiedImagesIn(body).filter((image) => inProject(target, shownPath(target, image)));
	for (const image of images) setCopiedImageSrc(image, srcIn(target, shownPath(target, image)));
	return images.length ? body.innerHTML : html;
}

async function isFile(path: string): Promise<boolean> {
	try {
		const st = await fileService.stat(path);
		return st.exists && !st.isDirectory;
	} catch {
		return false;
	}
}

// in the engine's order: a name without an extension tries each one in every folder
async function foundFile(target: ImagePasteTarget, paths: string[]): Promise<string | null> {
	const readable = paths.map((path) => inSession(path, target.root)).filter((path) => isAbsolutePath(path) || !isAbsolutePath(target.dir));
	for (const path of readable) if (await isFile(path)) return path;
	const bare = readable.filter((path) => !/\.[a-z0-9]+$/i.test(basename(path)));
	for (const ext of bare.length ? graphicExtensionsFor(compileEngine()) : [])
		for (const path of bare) if (await isFile(path + ext)) return path + ext;
	return null;
}

// the same name when that file is already there, as a second paste of the same picture finds it
async function copiedInto(target: ImagePasteTarget, file: string): Promise<string | null> {
	const { size } = await fileService.stat(file);
	const name = basename(file);
	const dot = name.lastIndexOf('.');
	const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
	for (let i = 0; i < 100; i++) {
		const free = i ? `${stem}-${i}${ext}` : name;
		const dest = joinPath(joinPath(target.dir, 'images'), free);
		const st = await fileService.stat(dest);
		if (!st.exists) await fileService.copy(file, dest);
		else if (st.isDirectory || st.size !== size) continue;
		return `images/${free}`;
	}
	return null;
}

async function newSrc(target: ImagePasteTarget, paths: string[]): Promise<string | null> {
	const file = await foundFile(target, paths);
	if (!file) return null;
	if (inProject(target, file)) return srcIn(target, file);
	return copiedInto(target, file).catch(() => null);
}

/** `html` with every copied picture pointed at from `target`, its file copied in when it is in another folder; one whose file is gone is taken out */
export async function movedImages(html: string, target: ImagePasteTarget): Promise<MovedImages> {
	const body = bodyOf(html);
	const moved = new Map<string, string>();
	const missing = new Set<string>();
	const answers = new Map<string, Promise<string | null>>();
	for (const image of copiedImagesIn(body)) {
		if (!answers.has(image.src)) answers.set(image.src, newSrc(target, image.paths));
		const src = await answers.get(image.src)!;
		if (src === null) {
			missing.add(image.src);
			image.element.remove();
			continue;
		}
		setCopiedImageSrc(image, src);
		moved.set(image.src, src);
	}
	return { html: body.innerHTML, moved, missing: [...missing] };
}

export function warnImagesNotFound(missing: string[]): void {
	toaster.warning({ title: m.paste_images_not_found({ names: missing.join(', ') }), duration: 8000 });
}
