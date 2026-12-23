// the open folder's mirror of a remote project, started when the folder holds `.texpile/mirror.json`
import { untrack } from 'svelte';
import { collabHost } from '$lib/collab/hostStore.svelte';
import { workspaceRoot, mainFile } from '$lib/workspace/workspaceStore';
import { fileMode } from '$lib/workspace/fileMode.svelte';
import { joinPath, relativeTo } from '$lib/workspace/fileSystem';
import { toaster } from '$lib/modals/toaster-svelte';
import { m } from '$lib/paraglide/messages';
import type { OverleafMirrorConfig } from '$lib/mirror/mirrorConfig';
import type { BidirectionalFsMirror } from '$lib/mirror/bidirectionalFsMirror';
import { readMirrorConfig } from '$lib/mirror/mirrorConfig';
import { sameServer } from '$lib/overleaf/mirror/sameServer';
import { confirmRemoteDelete } from '$lib/mirror/mirrorDeleteGuard';
import { mirrorStatus, type MirrorPeer } from '$lib/mirror/mirrorStatus.svelte';
import { remoteBuild } from '$lib/mirror/remoteBuild.svelte';
import { compileConfig, projectConfigSync } from '$lib/workspace/projectConfigSync.svelte';
import { overleafMirror } from '$lib/overleaf/mirror/startOverleafMirror';
import type { OverleafRemote } from '$lib/overleaf/mirror/overleafRemote';
import { suggesting } from '$lib/comments/activeSuggestions.svelte';
import { overleafErrorText } from '$lib/overleaf/ui/overleafErrorText';
import { mirrorDownloads } from '$lib/mirror/mirrorDownloads.svelte';
import { mirrorLeave } from '$lib/mirror/mirrorLeave';
import { mirrorSuggest } from '$lib/mirror/mirrorSuggest';
import { memoryFiles } from '$lib/files/service/memoryFiles';
import { disposeWhenLeft } from '$lib/mirror/tempFolder';
import { lockComments, mirrorFolderSide, type WorkspaceMirrorDeps } from './mirrorFolderSide';

function peersOf(awareness: NonNullable<typeof collabHost.files>['awareness']): MirrorPeer[] {
	return [...awareness.getStates()]
		.filter(([id]) => id !== awareness.clientID)
		.flatMap(([, state]) => {
			const user = (state as { user?: MirrorPeer }).user;
			return user?.name ? [{ name: user.name, color: user.color }] : [];
		});
}

/** the folder's comments follow the project's, once their file is read */
function attachMirrorReview(d: WorkspaceMirrorDeps, remote: () => OverleafRemote | null): void {
	$effect(() => {
		const current = remote();
		const root = workspaceRoot.current;
		void collabHost.buffersRev;
		const log = collabHost.sharedComments;
		const store = d.comments().store;
		if (!current || !log || !root || !store.following) return;
		let closed = false;
		untrack(() => {
			void (async () => {
				while (!closed && (store.loading || store.root !== root)) await new Promise((resolve) => setTimeout(resolve, 50));
				if (!closed) current.attachReview(log, (code) => code !== 'network' && toaster.error({ title: overleafErrorText(code) }));
			})();
		});
		return () => {
			closed = true;
			current.detachReview();
		};
	});
}

export function attachWorkspaceMirror(d: WorkspaceMirrorDeps): void {
	attachRemoteMainFile();
	let active = $state<OverleafRemote | null>(null);
	attachMirrorReview(d, () => active);
	$effect(() => {
		const root = workspaceRoot.current;
		void collabHost.buffersRev;
		const buffers = collabHost.files;
		if (!root || !buffers || d.guest() || fileMode.current) return;
		let mirror: BidirectionalFsMirror | null = null;
		let closed = false;
		function onAwareness() {
			mirrorStatus.peers = peersOf(buffers!.awareness);
		}
		untrack(() => {
			void (async () => {
				const config = await readMirrorConfig(root);
				if (config?.kind !== 'overleaf' || closed) return;
				mirrorStatus.begin(config.kind);
				mirrorStatus.server = config.server;
				mirrorStatus.projectUrl = `${config.server.replace(/\/+$/, '')}/project/${config.projectId}`;
				mirrorStatus.signIn = async () => {
					const account = await window.texpileOverleaf?.signIn(config.server).catch(() => null);
					if (closed || !account) return;
					mirrorStatus.selfName = account.name || account.email;
					if (mirror) active?.retryNow();
					else if (sameServer(account.server, config.server)) await run(config, root, buffers);
				};
				const account = await window.texpileOverleaf?.account().catch(() => null);
				if (closed) return;
				if (account && !sameServer(account.server, config.server)) {
					mirrorStatus.connection = 'offline';
					mirrorStatus.error = 'wrong-server';
					toaster.error({ title: m.overleaf_error_wrong_server({ server: config.server }) });
					return;
				}
				mirrorStatus.selfName = account ? account.name || account.email : '';
				await run(config, root, buffers);
			})();
		});
		async function run(config: OverleafMirrorConfig, root: string, buffers: NonNullable<typeof collabHost.files>): Promise<void> {
			let toldOffline = false;
			const {
				mirror: made,
				remote,
				build
			} = await overleafMirror(
				config,
				{
					...mirrorFolderSide(d, root, buffers),
					confirmRemoteDelete: (paths) => confirmRemoteDelete('Overleaf', paths),
					onDownloading: (paths) => (mirrorDownloads.pending = new Set(paths)),
					onConnection: (state, error) => {
						mirrorStatus.connection = state;
						mirrorStatus.error = state === 'online' ? '' : (error ?? mirrorStatus.error);
						mirrorStatus.readOnly = made?.remote.readOnly ?? false;
						collabHost.readOnly = mirrorStatus.readOnly || state !== 'online';
						lockComments(d, state !== 'online' || mirrorStatus.noReview);
						if (state === 'offline' && error && !toldOffline) toaster.error({ title: overleafErrorText(error) });
						toldOffline = state === 'offline';
					},
					onConflictCopy: (path, copy) => toaster.warning({ title: m.overleaf_offline_conflict({ path, copy }) }),
					onError: (code) => toaster.error({ title: overleafErrorText(code) })
				},
				() => suggesting.current
			);
			if (closed) return;
			mirror = made;
			mirrorLeave.remote = 'overleaf';
			mirrorLeave.unconfirmed = () => made.unconfirmed();
			mirrorDownloads.whenIdle = () => made.whenDownloaded();
			remote.onRootDocChanged = (path) => void d.files().applyMainFile(joinPath(root, path));
			remote.onNoReview = () => {
				mirrorStatus.noReview = true;
				lockComments(d, true);
				suggesting.current = false;
			};
			remoteBuild.current = build;
			if (compileConfig.current.latex.liveMode) projectConfigSync.setLiveMode(root, false);
			active = remote;
			mirrorSuggest.edit = (rel, from, to, insert) => remote.suggestEdit(rel, from, to, insert);
			buffers.awareness.on('change', onAwareness);
			await made.start();
			mirrorStatus.readOnly = made.remote.readOnly;
			collabHost.readOnly = mirrorStatus.readOnly || mirrorStatus.connection !== 'online';
		}
		return () => {
			closed = true;
			buffers.awareness.off('change', onAwareness);
			active = null;
			const stopped = mirror?.stop();
			mirrorLeave.unconfirmed = null;
			mirrorSuggest.edit = null;
			mirrorDownloads.whenIdle = null;
			mirrorDownloads.pending = new Set();
			remoteBuild.current = null;
			memoryFiles.clear();
			mirrorStatus.end();
			collabHost.readOnly = false;
			lockComments(d, false);
			void disposeWhenLeft(root, stopped);
		};
	});
}

/** the project's main file is the remote's root document too */
export function attachRemoteMainFile(): void {
	$effect(() => {
		const root = workspaceRoot.current;
		const main = mainFile.current;
		const build = remoteBuild.current;
		if (!root || !main || !build || mirrorStatus.connection !== 'online' || mirrorStatus.readOnly) return;
		void build.setMainFile(relativeTo(root, main).replace(/\\/g, '/')).catch((error) => {
			toaster.error({ title: overleafErrorText(error instanceof Error ? error.message : 'server') });
		});
	});
}
