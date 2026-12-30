import { Decoration, DecorationSet } from 'prosemirror-view';
import { Mapping, StepMap } from 'prosemirror-transform';
import type { EditorState, Transaction } from 'prosemirror-state';
import type { ImagePluginAction, ImagePluginSettings } from './types';
import { imagePluginKey } from './imagepluginutils';
import { joinPath, relativeInside, pathOfPickedFile } from '$lib/workspace/fileSystem';
import { fileService } from '$lib/files/service/fileService';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { noteViewing } from '$lib/editor/viewingNote';
import { knownLocalImageUrl, localImagePaths, localImageUrl } from './localImageUrl';

export const defaultExtraAttributes = {
	width: null,
	height: null,
	maxWidth: null
};

export function defaultCreateDecorations(state: EditorState) {
	return imagePluginKey.getState(state) || DecorationSet.empty;
}

function defaultFindPlaceholder(state: EditorState, id: object) {
	const decos = imagePluginKey.getState(state);
	const found = decos?.find(undefined, undefined, (spec) => spec.id === id);
	return found?.length ? found[0].from : undefined;
}

function defaultCreateState() {
	return {
		init() {
			return DecorationSet.empty;
		},
		apply(tr: Transaction, value: DecorationSet, oldState: EditorState): DecorationSet {
			const diffStart = tr.doc.content.findDiffStart(oldState.doc.content);
			const diffEnd = oldState.doc.content.findDiffEnd(tr.doc.content);
			const map = diffEnd && diffStart ? new StepMap([diffStart, diffEnd.a - diffStart, diffEnd.b - diffStart]) : new StepMap([0, 0, 0]);

			const pmMapping = new Mapping([map]);
			let set = value.map(pmMapping, tr.doc);

			const action: ImagePluginAction = tr.getMeta(imagePluginKey);
			if (action?.type === 'add') {
				// marks where the image lands while it saves, and draws nothing
				const widget = document.createElement('placeholder');
				const deco = Decoration.widget(action.pos, widget, {
					id: action.id
				});
				set = set.add(tr.doc, [deco]);
			} else if (action?.type === 'remove') {
				set = set.remove(set.find(undefined, undefined, (spec) => spec.id === action.id));
			}
			return set;
		}
	};
}

// settings shared by every editor mode; each creator supplies its own uploadFile/deleteSrc/downloadImage
const sharedImageSettings = {
	hasTitle: true,
	extraAttributes: defaultExtraAttributes,
	defaultTitle: 'Image title',
	defaultAlt: 'Image',
	enableResize: true,
	isBlock: true,
	minSize: 50,
	maxSize: 2000,
	scaleImage: true,
	createState: defaultCreateState,
	createDecorations: defaultCreateDecorations,
	findPlaceholder: defaultFindPlaceholder
};

// templates only get example content, never user images
const TEMPLATE_PLACEHOLDER_IMAGE = 'public/texpile/example_images/example_gradient_blue.png';

/** image settings for template editor mode: static placeholder, no uploads. */
export function createTemplateEditorSettings(): ImagePluginSettings {
	return {
		...sharedImageSettings,
		uploadFile: async (_file: File) => TEMPLATE_PLACEHOLDER_IMAGE,
		deleteSrc: async () => {},
		downloadImage: async () => ''
	} as ImagePluginSettings;
}

const LOCAL_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/** the path the file references the picture by, relative to `imageDir`; source mode's paste writes pictures here too */
export async function uploadLocalImage(file: File, imageDir: string): Promise<string> {
	if (collabHost.readOnly) {
		noteViewing();
		throw new Error('The folder takes no changes');
	}
	if (!LOCAL_IMAGE_TYPES.includes(file.type)) {
		dispatchEvent(new CustomEvent('toast', { detail: { message: 'Only PNG, JPEG, GIF and WebP images are supported.', timeout: 3000 } }));
		throw new Error('Unsupported image type');
	}
	// an image the user picked from inside the folder is referenced where it already is: copying it
	// would leave two identical files and swap the name they chose for a generated one. A pasted
	// image has no path and still gets copied in, which is the only way it can be referenced at all
	const already = relativeInside(imageDir, pathOfPickedFile(file));
	if (already) return already;
	const ext = (file.name.split('.').pop() || 'png').toLowerCase();
	// short but collision-resistant filename, e.g. images/pasted-image-a1b2c3d4.png
	const shortId = crypto.randomUUID().split('-')[0];
	const name = `pasted-image-${shortId}.${ext}`;
	const abs = joinPath(joinPath(imageDir, 'images'), name);
	await fileService.writeBinary(abs, file);
	// the node stores the on-disk-relative path the .tex needs; downloadImage resolves it for display
	return `images/${name}`;
}

/** read per call, not captured: a view outlives the file it was built for */
export function createLocalImageSettings(imageDir: () => string): ImagePluginSettings {
	return {
		...sharedImageSettings,
		uploadFile: (file: File) => uploadLocalImage(file, imageDir()),
		imageDir,
		pathsOf: (src: string) => localImagePaths(src, imageDir),
		downloadImage: (src: string) => localImageUrl(src, imageDir),
		knownImage: (src: string) => knownLocalImageUrl(src, imageDir),
		deleteSrc: async () => {}
	} as ImagePluginSettings;
}
