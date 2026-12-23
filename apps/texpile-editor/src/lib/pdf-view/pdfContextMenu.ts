// The PDF pane's right-click menu: copy what the text layer has selected.
import { Copy } from '@lucide/svelte';
import { toaster } from '$lib/modals/toaster-svelte';
import { showContextMenu, type ContextMenuItem } from '$lib/menus/contextMenu.svelte';
import { m } from '$lib/paraglide/messages';

/** `more`: the host's own items for this spot, under Copy */
export function openPdfContextMenu(event: MouseEvent, more: ContextMenuItem[] = []): void {
	event.preventDefault();
	// read now: a click on the menu can collapse the selection before Copy runs
	const text = window.getSelection()?.toString() ?? '';
	void showContextMenu(
		[
			{
				label: m.tbar_ctx_copy(),
				icon: Copy,
				keys: 'Mod+C',
				disabled: !text,
				onclick: () =>
					void navigator.clipboard.writeText(text).catch(() => toaster.info({ title: m.ctxmenu_copy_failed_toast(), duration: 3000 }))
			},
			...more
		],
		{ x: event.clientX, y: event.clientY }
	);
}
