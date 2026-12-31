// a raw block holding one picture alone, drawn as the picture's card on the canvas
import type { CanvasNodeViewConstructor } from '$lib/editor/canvas';
import type { FigureLanguage } from '$lib/draw/editor';
import { drawnChipView } from '$lib/editor/visual/extensions/drawnChips/drawnChipView';
import { openFile } from '$lib/workspace/workspaceStore';
import { insideTakenOut } from '$lib/editor/visual/suggest/record/suggestCaret';
import { pictureKey } from '../drawingCache';
import { pictureIndex, pictureOf } from './figureBlocks';
import { figureCardFace } from './figureCardFace';
import { OPEN_FIGURE, type OpenFigureDetail } from './figureEvents';

/** fromPdf: the compiled PDF can draw the picture (TikZ; CeTZ has no SyncTeX) */
export function figureCardChipView(
	language: FigureLanguage,
	title: () => string,
	fromPdf: boolean,
	fileOf?: (text: string) => string | null
): CanvasNodeViewConstructor {
	return (node, view, getPos, decorations) => {
		const picture = pictureOf(language, node.textContent) ?? '';
		const file = picture ? null : (fileOf?.(node.textContent) ?? null);
		function index(): number {
			const pos = getPos();
			return pos === undefined ? 0 : pictureIndex(language, view, pos);
		}
		function deleted(): boolean {
			const pos = getPos();
			const at = pos === undefined ? null : view.state.doc.nodeAt(pos);
			return !!at && insideTakenOut(view.state.doc, pos!, pos! + at.nodeSize);
		}
		const face = figureCardFace({
			key: pictureKey(picture),
			picture,
			index,
			file,
			title: title(),
			fromPdf,
			deleted,
			open() {
				if (deleted()) return;
				if (file) return openFile(file);
				const detail: OpenFigureDetail = { index: index(), source: picture };
				window.dispatchEvent(new CustomEvent(OPEN_FIGURE, { detail }));
			}
		});
		for (const key of face.reads ?? []) view.canvas.build.read(key, () => null);
		return drawnChipView(face, true, view, getPos, decorations);
	};
}
