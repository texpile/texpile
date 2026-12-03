import type * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';

/** one entry of the remote project; `id` stays the same across renames and moves */
export type RemoteEntry = { id: string; kind: 'doc' | 'file' | 'folder'; path: string; hash?: string };

export type RemoteChange =
	| { type: 'added'; entry: RemoteEntry }
	/** the entry as it was */
	| { type: 'removed'; entry: RemoteEntry }
	/** the entry at its new path, and everything under a folder with it */
	| { type: 'moved'; entry: RemoteEntry; from: string };

export type RemoteConnectionState = 'connecting' | 'online' | 'reconnecting' | 'offline';

export type MirrorRemoteEvents = {
	onChange(change: RemoteChange): void;
	/** connected again, or for the first time after starting offline: the tree may have moved on */
	onConnected(): void;
	onConnection(state: RemoteConnectionState, error?: string): void;
	/** the text both sides now agree on, the base of the next merge */
	onSynced(id: string, text: string): void;
	/** local text lost to the remote's in a merge */
	onConflict(id: string, localText: string): void;
	onError(code: string): void;
};

/** what the folder's text buffers give the remote: the doc they live in and the window's presence */
export type MirrorBuffers = { doc: Y.Doc; awareness: Awareness };

/** the far side a mirror folder follows: Overleaf now, a shared session's host later */
export type MirrorRemote = {
	readonly readOnly: boolean;
	readonly online: boolean;
	/** the remote's own hash of a file's bytes, compared with `RemoteEntry.hash` */
	hashOf(bytes: Uint8Array): Promise<string>;
	/** comments or suggestions the remote has not been told yet */
	hasUnsentReview(): boolean;
	/** the largest file the remote takes */
	readonly maxFileBytes: number;
	start(events: MirrorRemoteEvents, buffers: MirrorBuffers): Promise<void>;
	stop(): void;
	entries(): RemoteEntry[];
	/** keeps the doc and the text equal both ways; `base` is the last text both had, for a three-way merge */
	bindText(entry: RemoteEntry, text: Y.Text, base: string | undefined): Promise<void>;
	unbindText(id: string): void;
	boundText(id: string): Y.Text | null;
	download(entry: RemoteEntry): Promise<Uint8Array>;
	/** creates the file, or replaces the one at `path`; the entry is in `entries` from then on */
	write(path: string, bytes: Uint8Array): Promise<RemoteEntry | null>;
	createFolder(path: string): Promise<RemoteEntry | null>;
	move(from: string, to: string): Promise<void>;
	remove(path: string): Promise<void>;
};
