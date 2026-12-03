import type { MirrorConfig } from './mirrorConfig';
import type { RemoteConnectionState } from './mirrorRemote';

export type MirrorPeer = { name: string; color?: string | null };

/** the open folder's mirror, for the title bar and the file tree */
class MirrorStatus {
	kind = $state<MirrorConfig['kind'] | null>(null);
	connection = $state<RemoteConnectionState>('connecting');
	/** why the connection is down, an error code of the remote's */
	error = $state('');
	readOnly = $state(false);
	/** the address of the remote the folder follows */
	server = $state('');
	peers = $state<MirrorPeer[]>([]);
	/** signs in to the remote again, when it asks for that */
	signIn: (() => Promise<unknown>) | null = null;

	begin(kind: MirrorConfig['kind']): void {
		this.kind = kind;
		this.connection = 'connecting';
		this.error = '';
		this.readOnly = false;
		this.peers = [];
	}

	end(): void {
		this.kind = null;
		this.signIn = null;
		this.readOnly = false;
		this.peers = [];
	}
}

export const mirrorStatus = new MirrorStatus();
