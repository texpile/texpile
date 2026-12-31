import type { MirrorConfig } from './mirrorConfig';
import type { RemoteConnectionState } from './mirrorRemote';
import type { FolderSharing } from './unsharedFiles';

export type MirrorPeer = { name: string; color?: string | null };

/** the open folder's mirror, for the title bar and the file tree */
class MirrorStatus {
	kind = $state<MirrorConfig['kind'] | null>(null);
	connection = $state<RemoteConnectionState>('connecting');
	/** why the connection is down, an error code of the remote's */
	error = $state('');
	readOnly = $state(false);
	/** the remote keeps no suggestions, so Suggesting leaves the mode menu */
	noReview = $state(false);
	/** the address of the remote the folder follows */
	server = $state('');
	/** the remote's own page for what the folder follows, '' when it has none */
	projectUrl = $state('');
	peers = $state<MirrorPeer[]>([]);
	/** the reader's name on the remote, which its suggestions and comments carry there */
	selfName = $state('');
	/** what the file tree marks as not shared, null until the remote's files are known */
	sharing = $state.raw<FolderSharing | null>(null);
	/** signs in to the remote again, when it asks for that */
	signIn: (() => Promise<unknown>) | null = null;

	begin(kind: MirrorConfig['kind']): void {
		this.kind = kind;
		this.connection = 'connecting';
		this.error = '';
		this.readOnly = false;
		this.noReview = false;
		this.peers = [];
		this.projectUrl = '';
		this.selfName = '';
		this.sharing = null;
	}

	end(): void {
		this.kind = null;
		this.signIn = null;
		this.readOnly = false;
		this.noReview = false;
		this.peers = [];
		this.selfName = '';
		this.sharing = null;
	}
}

export const mirrorStatus = new MirrorStatus();
