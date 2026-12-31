import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';

/** a change made in the project's storage (`place`: GitHub or the server's name) changed, deleted or replaced what was changed here too, and the version here stayed */
export function tellPushKept(files: string[], place: string): void {
	if (!files.length) return;
	toaster.info({
		title: files.length === 1 ? m.cloud_push_kept_one({ name: files[0], place }) : m.cloud_push_kept_other({ count: files.length, place }),
		description: m.cloud_push_kept_desc({ place }),
		duration: 15_000
	});
}
