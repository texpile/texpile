import { pdfStore } from '$lib/stores/pdfStore';
import { mirrorStatus } from '$lib/mirror/mirrorStatus.svelte';
import { collabGuest } from '../guestStore.svelte';

function live(): boolean {
	return mirrorStatus.kind === 'session' && collabGuest.joined;
}

/** the host's streamed Typst preview, until this window runs its own */
export function mirrorShowsHostTypst(typstWanted: boolean): boolean {
	return live() && collabGuest.typstPreviewOffered && !typstWanted;
}

/** the host's compiled PDF, until this window has a PDF of its own */
export function mirrorShowsHostPdf(): boolean {
	return live() && !collabGuest.typstPreviewOffered && !pdfStore.current && collabGuest.pdf !== null;
}
