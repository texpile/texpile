// a Typst file is compiled as it is typed; the demo's preview also follows the document that is open
import { untrack } from 'svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { guestRelPath } from '$lib/collab/sessionProvider';
import { typstPreviewPaused } from '$lib/languages/typst/preview/previewPause';
import { activeFilePath } from '$lib/workspace/workspaceStore';
import { demoMain } from '$lib/demo/demoMainFile.svelte';
import { inDemo } from '$lib/demo/inDemo';
import { browserCompile, compilesAlone, isTypst, mainOfProject } from './browserCompile.svelte';

const TYPING_MS = 100;

export function typstLiveHere(): boolean {
	return compilesAlone() && isTypst(mainOfProject());
}

function followOpenDocument(): void {
	$effect(() => {
		const open = activeFilePath.current && guestRelPath(activeFilePath.current);
		if (open && (isTypst(open) || collabGuest.ytextFor(open)?.toString().includes('\\documentclass'))) demoMain.opened = open;
	});
	const main = $derived(mainOfProject());
	$effect(() => {
		if (main) untrack(() => browserCompile.showAgain(main));
	});
}

function followTyping(paneOpen: () => boolean): void {
	const live = $derived(typstLiveHere() && paneOpen() && !typstPreviewPaused.current);
	const main = $derived(live ? mainOfProject() : null);
	$effect(() => {
		const doc = collabGuest.sessionDoc;
		if (!doc || !main) return;
		untrack(() => void browserCompile.runLive());
		let timer: ReturnType<typeof setTimeout> | undefined;
		function compileSoon(): void {
			timer ??= setTimeout(() => {
				timer = undefined;
				void browserCompile.runLive();
			}, TYPING_MS);
		}
		doc.on('update', compileSoon);
		return () => {
			clearTimeout(timer);
			doc.off('update', compileSoon);
		};
	});
}

export function followBrowserPreview(paneOpen: () => boolean): void {
	if (!__WEB__) return;
	if (inDemo) followOpenDocument();
	followTyping(paneOpen);
}
