// a TikZ or CeTZ picture on the canvas: what the figure engine or the last compile drew of it, else its placeholder,
// and the action that opens it in its figure tab
import { Pencil } from '@lucide/svelte';
import { faceElement, setLook, type BlockAction, type ReplacedContent } from '$lib/editor/canvas';
import type { ChipFace } from '$lib/editor/visual/extensions/drawnChips/chipFace';
import { pictureAt, reloadPicture, type Picture } from '$lib/editor/visual/extensions/image/canvas/imagePicture';
import { textNow } from '$lib/buffers/textNow';
import { m } from '$lib/paraglide/messages';
import { picturesIn } from '../anchor/pictureTree';
import { cachedDrawing, loadSavedDrawing, onDrawingsChange, pictureKey } from '../drawingCache';
import { canEditFigures } from '../engine/figureAvailable';
import { onCompiledChange, resolveCardPicture } from './compiled/compiledPictures.svelte';
import { figurePlaceholderFace } from './figurePlaceholderFace';
import { onDocumentTextPtChange, pictureScale } from './pictureTextSize.svelte';

export type FigureCardParts = {
	/** the drawing cache's key and the picture's source, with its place among the file's pictures for the compiled crop */
	key: string;
	picture: string;
	index(): number;
	/** the picture is the first one in this file, and the paper holds only its \input */
	file?: string | null;
	title: string;
	/** a figure the compiled PDF can draw (TikZ; CeTZ has no SyncTeX) */
	fromPdf: boolean;
	/** taken out by a suggestion, so it has no figure tab */
	deleted?(): boolean;
	open(): void;
};

const shown = new Set<string>();
// a compiled crop's size in css px, which its bitmap holds at the PDF's resolution
const cropSizes = new Map<string, { width: number; height: number }>();
let watching = false;

function watchPictures(): void {
	if (watching) return;
	watching = true;
	function again(): void {
		for (const key of shown) reloadPicture(window, key);
	}
	onDrawingsChange(again);
	onCompiledChange(again);
	onDocumentTextPtChange(again);
}

function svgUrl(svg: string | null): string {
	return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : '';
}

async function firstPictureIn(file: string): Promise<string | null> {
	const text = await textNow(file).catch(() => '');
	const [first] = picturesIn(text);
	return first ? text.slice(first.from, first.to) : null;
}

async function cardUrl(parts: FigureCardParts, key: string): Promise<string> {
	if (!parts.fromPdf) return svgUrl(cachedDrawing(parts.key));
	const picture = parts.file ? await firstPictureIn(parts.file) : parts.picture;
	if (!picture) return '';
	if (parts.file) await loadSavedDrawing(pictureKey(picture));
	const card = await resolveCardPicture(pictureKey(picture), picture, parts.file ? 0 : parts.index(), parts.file);
	if (card.compiled) {
		cropSizes.set(key, { width: card.compiled.width, height: card.compiled.height });
		return card.compiled.url;
	}
	cropSizes.delete(key);
	return svgUrl(card.svg);
}

function pictureContent(picture: Picture, key: string): ReplacedContent {
	return {
		intrinsic(style) {
			if (picture.state !== 'ready') return null;
			const { width, height } = cropSizes.get(key) ?? picture;
			const scale = pictureScale(style.layout.font.sizePx);
			return { width: width * scale, height: height * scale };
		},
		paint(ctx, box) {
			if (picture.state === 'ready') ctx.drawImage(picture.image, box.x, box.y, box.width, box.height);
		}
	};
}

function languageOf(parts: FigureCardParts): 'TikZ' | 'CeTZ' {
	return parts.fromPdf ? 'TikZ' : 'CeTZ';
}

/** the card's action in the bar over it while it is selected */
function cardActions(parts: FigureCardParts): readonly BlockAction[] {
	if (!canEditFigures(languageOf(parts)) || parts.deleted?.()) return [];
	return [{ key: 'edit-figure', label: m.figure_edit({ language: languageOf(parts) }), icon: Pencil, run: parts.open }];
}

export function figureCardFace(parts: FigureCardParts): ChipFace {
	watchPictures();
	if (!parts.file && !cachedDrawing(parts.key)) void loadSavedDrawing(parts.key);
	const key = `figure\n${parts.file ?? parts.key}`;
	shown.add(key);
	const picture = pictureAt(window, key, () => cardUrl(parts, key));
	const drawn = picture.state === 'ready';
	const dom = faceElement('div', 'figure-card');
	setLook(dom, { display: 'flex', justifyContent: 'center', margin: 'calc(var(--spacing) * 2) 0', padding: 'calc(var(--spacing) * 2)' });
	const editable = canEditFigures(languageOf(parts));
	if (editable) {
		dom.on.dblclick = () => {
			parts.open();
			return true;
		};
	}
	const frame = dom.appendChild(faceElement('div', 'figure-card-frame'));
	// the block bar's action shows on hover, as an image's Crop does
	frame.anchor = 'picture';
	const loading = picture.state === 'loading';
	setLook(frame, drawn ? { position: 'relative', maxWidth: '100%' } : { position: 'relative', width: '100%', maxWidth: '28rem' });
	if (drawn) {
		// on white in dark mode: a picture's black ink is made for paper
		const ground = frame.appendChild(faceElement('div', 'figure-card-ground'));
		setLook(ground, {
			display: 'flex',
			justifyContent: 'center',
			backgroundColor: 'light-dark(transparent, white)'
		});
		const image = ground.appendChild(faceElement('img', 'compiled-picture'));
		image.setAttribute('alt', parts.title);
		image.setAttribute('data-source', cropSizes.has(key) ? 'pdf' : 'drawing');
		image.replaced = pictureContent(picture, key);
		setLook(image, { maxWidth: '100%', height: 'auto', fontSize: 'var(--text-base)' });
	} else if (loading) setLook(frame.appendChild(faceElement('div', 'figure-card-loading')), { height: 'calc(var(--spacing) * 36)' });
	else frame.appendChild(figurePlaceholderFace(parts.title, editable ? m.figure_card_open() : m.figure_needs_desktop()));
	return { dom, line: true, reads: [{ kind: 'bitmap', source: key }], actions: () => cardActions(parts) };
}
