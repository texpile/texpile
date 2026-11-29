// Paste in the visual editors, ahead of each dialect's own source parse: HTML from another app comes
// in as the writing it holds, Markdown text as its formatting, and Mod+Shift+V as plain text. With
// Smart Paste off, what another app put on the clipboard pastes as its plain text; the file's own
// language still parses, as a copy from the source editor needs it to.
import { Plugin } from 'prosemirror-state';
import { Fragment, Slice, type Node as PMNode, type Schema } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { keydownHandler } from 'prosemirror-keymap';
import { unwrapListSlice } from 'prosemirror-flat-list';
import { settings } from '$lib/settings';
import { cleanPastedHtml, isCodeEditorCopy } from './pastedHtmlCleanup';
import { isTexpileCopy, texpileClipboardParser, texpileClipboardSerializer } from './texpileCopy';
import { toLf } from '$lib/workspace/edits/lineEndings';
import { keepSavableImages, leavesOutImages, pastedImageSaving, warnImagesLeftOut, type PasteDialect } from './pastedImages';
import { looksLikeMarkdown, markdownSlice } from './markdownPaste';
import { pasteWithoutFormatting } from './visualClipboardPaste';
import { pasteReadingOfText } from './pasteReadingOfText';
import { convertPastedMathHtml, schemaMathSyntax } from './pastedMath';
import { convertDollarMathHtml } from './pastedDollarMath';
import { convertPastedRawBlocksHtml } from './pastedRawBlocks';
import { selectionAfterBlockCut } from './block/blockCutSelection';
import { closedBlockPasteSlice } from './block/closedBlockPaste';
import { blockMathClipboard } from './block/blockMathClipboard';
import { beginImageCopy, textWithMovedSrcs } from './images/copiedImagePaths';
import {
	imagesMovedNow,
	movedImages,
	movesImages,
	viewImagePasteTarget,
	warnImagesNotFound,
	type ImagePasteTarget
} from './images/movedImages';

// LaTeX has no header cell its file can hold, so a pasted table's header row comes in as ordinary cells
export function withoutHeaderCells(slice: Slice, schema: Schema): Slice {
	const { table_header: header, table_cell: cell } = schema.nodes;
	if (!header || !cell) return slice;
	function swap(fragment: Fragment): Fragment {
		const kids: PMNode[] = [];
		fragment.forEach((node) => {
			if (node.isText) kids.push(node);
			else if (node.type === header) kids.push(cell.create(node.attrs, swap(node.content), node.marks));
			else kids.push(node.copy(swap(node.content)));
		});
		return Fragment.fromArray(kids);
	}
	return new Slice(swap(slice.content), slice.openStart, slice.openEnd);
}

/** reads text in the file's own language into the editor; false when the text is not in it */
export type SourceTextPaste = (view: EditorView, text: string) => boolean;

function pasteMarkdown(view: EditorView, text: string, dialect: PasteDialect): boolean {
	const slice = markdownSlice(text, view.state.schema);
	if (!slice) return false;
	const kept = keepSavableImages(slice, view, dialect, true);
	pasteReadingOfText(view, text, dialect === 'latex' ? withoutHeaderCells(kept, view.state.schema) : kept);
	if (leavesOutImages(slice, dialect)) warnImagesLeftOut();
	return true;
}

/** the Markdown editor's own language */
export function pasteMarkdownSource(view: EditorView, text: string): boolean {
	return looksLikeMarkdown(text, 'markdown') && pasteMarkdown(view, text, 'markdown');
}

// the copy's pictures are looked for or copied in first, then it pastes as it would have
async function pasteWithMovedImages(view: EditorView, html: string, text: string, target: ImagePasteTarget): Promise<void> {
	const { html: moved, moved: srcs, missing } = await movedImages(html, target);
	if (view.isDestroyed) return;
	if (missing.length) warnImagesNotFound(missing);
	const clipboardData = new DataTransfer();
	clipboardData.setData('text/html', moved);
	clipboardData.setData('text/plain', textWithMovedSrcs(text, srcs));
	view.pasteHTML(moved, new ClipboardEvent('paste', { clipboardData }));
}

export function visualSmartPaste(dialect: PasteDialect, schema: Schema, pasteSource: SourceTextPaste): Plugin {
	let fromTexpile = false;
	// the closed block of a whole-paragraph copy, for the paste whose HTML it came in
	let htmlFromTexpile = false;
	// set by the latest paste's transform, told only once that paste is the one going in
	let leftOut = false;
	const imageSaving = pastedImageSaving();
	return new Plugin({
		...imageSaving,
		view(view) {
			const saving = imageSaving.view!(view);
			const clipboard = blockMathClipboard(view);
			return {
				update: saving.update,
				destroy() {
					saving.destroy?.();
					clipboard.destroy();
				}
			};
		},
		appendTransaction: selectionAfterBlockCut,
		props: {
			clipboardSerializer: texpileClipboardSerializer(schema),
			clipboardParser: texpileClipboardParser(schema),
			transformCopied(slice, view) {
				beginImageCopy(view);
				return unwrapListSlice(slice);
			},
			handleKeyDown: keydownHandler({
				'Mod-Shift-v': (_state, _dispatch, view) => {
					if (view) void pasteWithoutFormatting(view);
					return true;
				}
			}),
			transformPastedHTML(html, view) {
				fromTexpile = htmlFromTexpile = isTexpileCopy(html);
				const target = fromTexpile ? viewImagePasteTarget(view, dialect) : null;
				const cleaned = target ? imagesMovedNow(html, target) : fromTexpile ? html : cleanPastedHtml(html);
				// a Texpile copy holds its math as math already, and a dollar in its text is a dollar
				const own = fromTexpile ? cleaned : convertDollarMathHtml(cleaned);
				return convertPastedMathHtml(dialect === 'markdown' ? own : convertPastedRawBlocksHtml(own, dialect), schemaMathSyntax(schema));
			},
			transformPasted(slice, view, plain) {
				leftOut = leavesOutImages(slice, dialect);
				const placed = htmlFromTexpile && !plain && !view.dragging ? closedBlockPasteSlice(view.state, slice) : slice;
				htmlFromTexpile = false;
				const kept = keepSavableImages(placed, view, dialect, !plain && !view.dragging && !fromTexpile);
				return dialect === 'latex' ? withoutHeaderCells(kept, view.state.schema) : kept;
			},
			handleDrop(_view, _event, _slice, moved) {
				if (leftOut && !moved) warnImagesLeftOut();
				leftOut = false;
				return false;
			},
			handlePaste(view, event) {
				const imagesLeftOut = leftOut;
				leftOut = false;
				const clipboard = event.clipboardData;
				if (!clipboard || view.state.selection.$from.parent.type.spec.code) return false;
				const html = clipboard.getData('text/html');
				const text = toLf(clipboard.getData('text/plain'));
				const smart = settings.current.smartPaste !== false;
				// a code editor's copy is its text with colors on: in the file's own language, it is read as that
				if (html && text && isCodeEditorCopy(html) && pasteSource(view, text)) return true;
				if (html && text && !isTexpileCopy(html) && !smart) return view.pasteText(text);
				if (html && isTexpileCopy(html)) {
					const target = viewImagePasteTarget(view, dialect);
					if (target && movesImages(html, target)) {
						void pasteWithMovedImages(view, html, text, target);
						return true;
					}
				}
				if (html) {
					// ProseMirror's own paste of the HTML goes ahead
					if (imagesLeftOut) warnImagesLeftOut();
					return false;
				}
				if (!text || !(smart || dialect === 'markdown')) return false;
				return looksLikeMarkdown(text, dialect) && pasteMarkdown(view, text, dialect);
			}
		}
	});
}
