import { landingFile } from '$lib/workspace/landingFile';
import { collabGuest } from './guestStore.svelte';
import { GUEST_ROOT, sessionProvider } from './sessionProvider';

/** the file a browser guest starts on: the host's main file, else the one a folder on disk would open */
export async function guestLandingFile(): Promise<string | null> {
	const texts = collabGuest.files.filter((f) => f.kind === 'text').map((f) => f.rel);
	const main = collabGuest.hostMainFile;
	if (main && texts.includes(main)) return main;
	for (const ext of ['tex', 'typ']) {
		const found = await landingFile(GUEST_ROOT, await sessionProvider.scanFiles(GUEST_ROOT, [ext]), sessionProvider.readText);
		if (found) return found;
	}
	return texts[0] ?? null;
}
