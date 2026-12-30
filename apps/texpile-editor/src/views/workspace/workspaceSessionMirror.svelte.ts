// the open folder's mirror of the session it was made for, started when the folder holds `.texpile/mirror.json` of a session
import { untrack } from 'svelte';
import { serverName } from '$lib/cloud/servers/serverNames.svelte';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { collabGuest } from '$lib/collab/guestStore.svelte';
import { sessionMirror } from '$lib/collab/mirror/startSessionMirror';
import { finishSessionFolder } from '$lib/collab/mirror/finishSessionFolder';
import { activeSessionMirror } from '$lib/collab/mirror/activeSessionMirror.svelte';
import { confirmRemoteDelete } from '$lib/mirror/mirrorDeleteGuard';
import { readMirrorConfig } from '$lib/mirror/mirrorConfig';
import { mirrorDownloads } from '$lib/mirror/mirrorDownloads.svelte';
import { mirrorLeave } from '$lib/mirror/mirrorLeave';
import { disposeWhenLeft } from '$lib/mirror/tempFolder';
import { mirrorStatus, type MirrorPeer } from '$lib/mirror/mirrorStatus.svelte';
import { suggesting } from '$lib/comments/activeSuggestions.svelte';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import { userData } from '$lib/storage/userData';
import { fileMode } from '$lib/workspace/fileMode.svelte';
import { workspaceRoot } from '$lib/workspace/workspaceStore';
import { lockComments, mirrorFolderSide, type WorkspaceMirrorDeps } from './mirrorFolderSide';

function peersOf(awareness: NonNullable<typeof collabHost.files>['awareness']): MirrorPeer[] {
	return [...awareness.getStates()]
		.filter(([id]) => id !== awareness.clientID)
		.flatMap(([, state]) => {
			const user = (state as { user?: MirrorPeer }).user;
			return user?.name ? [{ name: user.name, color: user.color }] : [];
		});
}

function remoteName(): string {
	if (!collabGuest.cloud) return m.session_mirror_remote();
	const { server } = collabGuest.link;
	return server ? serverName(server) : m.session_mirror_remote_cloud();
}

export function attachSessionMirror(d: WorkspaceMirrorDeps): void {
	$effect(() => {
		const root = workspaceRoot.current;
		void collabHost.buffersRev;
		const buffers = collabHost.files;
		if (!root || !buffers || d.guest() || fileMode.current) return;
		let closed = false;
		let stop: (() => Promise<void>) | null = null;
		function onAwareness() {
			mirrorStatus.peers = peersOf(buffers!.awareness);
		}
		untrack(() => {
			void (async () => {
				const config = await readMirrorConfig(root);
				// a session folder opened with no session of this window is a plain folder
				if (closed) return;
				if (config?.kind !== 'session' || !collabGuest.joined) return activeSessionMirror.onFilled?.();
				mirrorStatus.begin('session');
				let finished = false;
				const mirror = sessionMirror({
					...mirrorFolderSide(d, root, buffers),
					confirmRemoteDelete: (paths) => confirmRemoteDelete(remoteName(), paths),
					onDownloading: (paths) => (mirrorDownloads.pending = new Set(paths)),
					onConnection: (state, error) => {
						mirrorStatus.connection = state;
						mirrorStatus.error = state === 'online' ? '' : (error ?? '');
						collabHost.readOnly = state !== 'online';
						lockComments(d, state !== 'online');
						if (state === 'offline' && !finished) void finish();
					},
					onConflictCopy: (path, copy) => toaster.warning({ title: m.session_mirror_conflict({ path, copy }) }),
					onError: (message) => toaster.error({ title: m.session_mirror_error({ message }) })
				});
				void mirror.filled.then(() => activeSessionMirror.onFilled?.());
				async function finish() {
					finished = true;
					await finishSessionFolder(root!, () => mirror.stop());
				}
				buffers.awareness.on('change', onAwareness);
				activeSessionMirror.finish = finish;
				mirrorLeave.remote = 'session';
				mirrorLeave.unconfirmed = () => mirror.unconfirmed();
				mirrorDownloads.whenIdle = () => mirror.whenDownloaded();
				stop = async () => {
					buffers.awareness.off('change', onAwareness);
					activeSessionMirror.finish = null;
					await mirror.stop();
				};
				if (closed) return void stop();
				await mirror.start();
			})();
		});
		return () => {
			closed = true;
			const stopped = stop?.();
			mirrorLeave.unconfirmed = null;
			mirrorDownloads.whenIdle = null;
			mirrorDownloads.pending = new Set();
			mirrorStatus.end();
			collabHost.readOnly = false;
			lockComments(d, false);
			void disposeWhenLeft(root, stopped);
		};
	});

	// a mirrored folder's own mode goes to the host, which records its edits as suggestions, or to the shared project's other windows
	$effect(() => {
		if (mirrorStatus.kind !== 'session') return;
		const on = suggesting.current && collabGuest.canSuggest;
		const author = userData.current.commentAuthor || userData.current.collabName || collabGuest.selfName;
		untrack(() => {
			collabGuest.setSuggesting(on);
			collabGuest.setAuthor(author);
		});
	});
}
