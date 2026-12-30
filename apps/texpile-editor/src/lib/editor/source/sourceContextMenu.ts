// The source editor's right-click menu: what the editor can do at the pointer, as items for the
// shared menu (lib/menus).
import { viewing } from '$lib/comments/activeSuggestions.svelte';
import type { EditorView as CMView } from '@codemirror/view';
import { selectAll } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import {
	ArrowRight,
	BookMarked,
	BookPlus,
	Scissors,
	Copy,
	ClipboardPaste,
	Search,
	MessageSquarePlus,
	TextCursorInput
} from '@lucide/svelte';
import { copySelection, cutSelection, pasteAtCursor } from '$lib/editor/source/cmClipboardUtils';
import { hasSourcePaste, pasteIntoSource } from '$lib/editor/source/paste/cmSourcePaste';
import { showContextMenu, type ContextMenuItem } from '$lib/menus/contextMenu.svelte';
import { m } from '$lib/paraglide/messages';
import { domSelectionRect, refineMenuItems } from '$lib/ai/refine/refineMenu';
import { sourceImageItems } from '$lib/ai/imageToLatex/imageToLatexMenu';
import { activeFilePath } from '$lib/workspace/workspaceStore';
import { renameAtCursor, renameLabelOf, renameTargetOf } from '$lib/languages/latex/intellisense/rename/renameCommand';

export type SourceMenuDeps = {
	onSyncToPdf?: (line: number) => void;
	onAddComment?: (from: number, to: number) => void;
	onInsertCitation?: () => void;
	onCiteByDoi?: () => void;
	/** preview = the Typst pane, not the PDF viewer */
	syncTarget?: 'pdf' | 'preview';
};

export function openSourceContextMenu(event: MouseEvent, view: CMView, deps: SourceMenuDeps): void {
	event.preventDefault();
	const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
	const main = view.state.selection.main;
	const line = view.state.doc.lineAt(pos ?? main.head).number;
	const selection = main.empty ? null : { from: main.from, to: main.to };
	const items: ContextMenuItem[] = [
		{ label: m.tbar_ctx_cut(), icon: Scissors, keys: 'Mod+X', disabled: !selection, onclick: () => void cutSelection(view) },
		{ label: m.tbar_ctx_copy(), icon: Copy, keys: 'Mod+C', disabled: !selection, onclick: () => void copySelection(view) },
		{ label: m.tbar_ctx_paste(), icon: ClipboardPaste, keys: 'Mod+V', onclick: () => void pasteIntoSource(view) },
		// where Paste converts, the plain one sits beside it
		...(hasSourcePaste(view.state)
			? [{ label: m.ctxmenu_paste_without_formatting(), command: 'editor.pasteWithoutFormatting', onclick: () => void pasteAtCursor(view) }]
			: []),
		{
			label: m.tbar_ctx_select_all(),
			keys: 'Mod+A',
			onclick: () => {
				selectAll(view);
				view.focus();
			}
		}
	];
	const image = sourceImageItems(view, pos, activeFilePath.current ?? '');
	if (image.length) items.push({ separator: true }, ...image);
	const refine = refineMenuItems(!!selection, domSelectionRect);
	if (refine.length) items.push({ separator: true }, ...refine);
	// the same gesture the margin pill offers, for people who reach for the menu instead; disabled
	// rather than hidden with nothing selected, so it is discoverable
	if (deps.onAddComment && !viewing.current) {
		const add = deps.onAddComment;
		items.push(
			{ separator: true },
			{
				label: m.comments_add(),
				icon: MessageSquarePlus,
				disabled: !selection,
				onclick: () => selection && add(selection.from, selection.to)
			}
		);
	}
	// the citation sources share one group
	if (deps.onInsertCitation || deps.onCiteByDoi) items.push({ separator: true });
	if (deps.onInsertCitation) {
		const cite = deps.onInsertCitation;
		items.push({ label: m.zotero_insert_citation(), icon: BookMarked, onclick: () => cite() });
	}
	if (deps.onCiteByDoi) {
		const cite = deps.onCiteByDoi;
		items.push({ label: m.cite_doi_insert(), icon: BookPlus, onclick: () => cite() });
	}
	const renaming = pos === null ? null : renameTargetOf(view, pos);
	if (renaming)
		items.push(
			{ separator: true },
			{
				label: renameLabelOf(renaming.kind),
				icon: TextCursorInput,
				command: 'editor.renameSymbol',
				onclick: () => renameAtCursor(view, renaming.from)
			}
		);
	items.push(
		{ separator: true },
		{ label: m.tbar_ctx_find(), icon: Search, command: 'editor.find', onclick: () => void openSearchPanel(view) }
	);
	if (deps.onSyncToPdf) {
		const sync = deps.onSyncToPdf;
		items.push(
			{ separator: true },
			{
				label: deps.syncTarget === 'preview' ? m.tbar_ctx_show_in_preview() : m.tbar_ctx_show_in_pdf(),
				icon: ArrowRight,
				onclick: () => sync(line)
			}
		);
	}
	void showContextMenu(items, { x: event.clientX, y: event.clientY });
}
