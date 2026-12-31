// in the browser Typst already runs for the document, so a CeTZ card is drawn without its figure tab
import { idleRelease } from '$lib/idleRelease';
import { loadedText } from '$lib/collab/currentSession';
import { drawingToSvg } from '$lib/draw/editor/drawing/drawingSvg';
import { activeFilePath, workspaceRoot } from '$lib/workspace/workspaceStore';
import { pictureOfCard } from '../anchor/figureAnchors';
import { openFigureCount } from '../anchor/openFigures.svelte';
import { cachedDrawing, pictureKey, saveDrawing } from '../drawingCache';
import { stopBrowserCetz } from '../engine/browserCetzEngine';
import { figureProvider } from '../engine/figureProvider';

const IDLE_MS = 60_000;

const restWhenIdle = idleRelease(IDLE_MS, () => openFigureCount() > 0, stopBrowserCetz);
const drawing = new Map<string, Promise<void>>();

async function draw(card: { index: number; source: string }): Promise<void> {
	const path = activeFilePath.current;
	const text = path && loadedText(path);
	const span = text && pictureOfCard(path, text, card);
	if (!span) return;
	const { language, engine } = figureProvider(path, { root: () => workspaceRoot.current ?? '', preamble: async () => '' });
	const picture = language.readPicture(
		text,
		language.listPictures(text).findIndex((p) => p.from === span.from)
	);
	if (!picture) return;
	restWhenIdle();
	const drawn = await language.render(engine, text, picture);
	saveDrawing(pictureKey(text.slice(span.from, span.to)), drawingToSvg(drawn.drawing, drawn.fonts, drawn.outline));
}

/** null for a picture Typst cannot draw, whose card keeps its placeholder */
export async function browserCetzPicture(key: string, card: { index: number; source: string }): Promise<string | null> {
	const kept = cachedDrawing(key);
	if (kept || !card.source) return kept;
	let drawn = drawing.get(key);
	if (!drawn) {
		drawn = draw(card)
			.catch(() => {})
			.finally(() => drawing.delete(key));
		drawing.set(key, drawn);
	}
	await drawn;
	return cachedDrawing(key);
}
