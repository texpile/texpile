import { promptAsk } from '$lib/modals/confirm.svelte';
import { m } from '$lib/paraglide/messages';

/** the open mirror folder's own answer to whether leaving would lose edits */
export const mirrorLeave: { unconfirmed: (() => boolean) | null; remote: 'overleaf' | 'session' } = {
	unconfirmed: null,
	remote: 'overleaf'
};

export function hasUnconfirmedEdits(): boolean {
	return !!mirrorLeave.unconfirmed?.();
}

/** false when the person chose to wait */
export async function confirmMirrorLeave(): Promise<boolean> {
	if (!hasUnconfirmedEdits()) return true;
	const choice = await promptAsk({
		message: mirrorLeave.remote === 'overleaf' ? m.mirror_unsent_overleaf() : m.mirror_unsent_session(),
		buttons: [
			{ id: 'close', label: m.mirror_unsent_close() },
			{ id: 'wait', label: m.mirror_unsent_wait(), primary: true }
		],
		cancelId: 'wait'
	});
	return choice === 'close';
}
