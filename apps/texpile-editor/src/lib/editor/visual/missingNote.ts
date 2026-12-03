import { mirrorDownloads } from '$lib/mirror/mirrorDownloads.svelte';
import { m } from '$lib/paraglide/messages';

/** what a picture that is not on disk says in its place: a file still on its way is not missing */
export function missingNote(path: string): string {
	return mirrorDownloads.covers(path) ? m.image_downloading_note({ path }) : m.image_missing_note({ path });
}
