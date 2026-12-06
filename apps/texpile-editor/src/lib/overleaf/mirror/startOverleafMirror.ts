import { BidirectionalFsMirror, type MirrorWorkspace } from '$lib/mirror/bidirectionalFsMirror';
import type { OverleafMirrorConfig } from '$lib/mirror/mirrorConfig';
import type { RemoteBuild } from '$lib/mirror/remoteBuild.svelte';
import { OverleafRemote } from './overleafRemote';
import { OverleafRemoteBuild } from './overleafRemoteBuild';

/** the mirror of an Overleaf project, for the folder that holds it, and the compiler the folder builds with; `trackEdits`
 *  makes typing go out tracked */
export async function overleafMirror(
	config: OverleafMirrorConfig,
	workspace: MirrorWorkspace,
	trackEdits: () => boolean
): Promise<{ mirror: BidirectionalFsMirror; remote: OverleafRemote; build: RemoteBuild }> {
	const account = await window.texpileOverleaf?.account().catch(() => null);
	const remote = new OverleafRemote(config.projectId, account?.userId ?? '', trackEdits);
	return { mirror: new BidirectionalFsMirror(workspace, remote), remote, build: new OverleafRemoteBuild(config.projectId, remote) };
}
