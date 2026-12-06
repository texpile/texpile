import { promptAsk } from '$lib/modals/confirm.svelte';
import { m } from '$lib/paraglide/messages';

const LISTED = 12;

/** files deleted outside the app: ask once before the remote loses them too */
export async function confirmRemoteDelete(remote: string, paths: string[]): Promise<boolean> {
	const listed = paths.slice(0, LISTED).join('\n') + (paths.length > LISTED ? '\n...' : '');
	const choice = await promptAsk({
		message: m.mirror_delete_message({ count: paths.length }),
		detail: m.mirror_delete_detail({ remote, files: listed }),
		buttons: [
			{ id: 'delete', label: m.mirror_delete_confirm({ remote }) },
			{ id: 'keep', label: m.mirror_delete_keep({ remote }), primary: true }
		],
		cancelId: 'keep',
		danger: true
	});
	return choice === 'delete';
}
