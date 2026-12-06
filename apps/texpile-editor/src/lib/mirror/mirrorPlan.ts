import type { RemoteEntry } from './mirrorRemote';

/** an entry as it stood at the last sync, when the folder and the remote agreed on it */
export type RecordedEntry = { path: string; kind: RemoteEntry['kind']; hash?: string };

export type MirrorAction =
	| { do: 'moveLocal'; from: string; to: string }
	/** the doc is in the folder: bind it, merging from the recorded base when there is one */
	| { do: 'bind'; entry: RemoteEntry }
	/** the folder takes the remote's version; `keepLocal` saves the folder's own beside it first */
	| { do: 'fetch'; entry: RemoteEntry; keepLocal?: boolean }
	| { do: 'record'; entry: RemoteEntry }
	| { do: 'upload'; path: string; kind: 'file' | 'dir' }
	| { do: 'removeLocal'; path: string }
	| { do: 'removeRemote'; entry: RemoteEntry }
	| { do: 'moveRemote'; entry: RemoteEntry; to: string };

export type MirrorPlanInput = {
	remote: RemoteEntry[];
	recorded: Map<string, RecordedEntry>;
	/** the folder's mirrored paths */
	local: Map<string, 'file' | 'dir'>;
	/** the folder's hash of each file the remote also has at that path */
	localHashes: Map<string, string>;
	/** recorded paths the remote no longer has whose content changed in the folder since the record */
	changedLocally: Set<string>;
	/** the folder's new path of each file that moved there from its remote entry, by entry id */
	movedLocally?: Map<string, string>;
};

function under(path: string, dir: string): boolean {
	return path.startsWith(dir + '/');
}

/** what brings the folder and the remote together after either moved on without the other */
export function planMirror(input: MirrorPlanInput): MirrorAction[] {
	const { remote, recorded, localHashes, changedLocally } = input;
	const movedTo = new Map([...(input.movedLocally ?? [])].map(([path, id]) => [id, path]));
	const local = new Map(input.local);
	const remotePaths = new Set(remote.map((entry) => entry.path));
	const moves: MirrorAction[] = [];
	const fetches: MirrorAction[] = [];
	const rest: MirrorAction[] = [];
	const uploads: MirrorAction[] = [];
	const removals: MirrorAction[] = [];
	const remoteRemovals: MirrorAction[] = [];
	const remoteMoves: MirrorAction[] = [];

	for (const entry of remote) {
		const was = recorded.get(entry.id);
		if (was && was.path !== entry.path && local.has(was.path) && !local.has(entry.path)) {
			moves.push({ do: 'moveLocal', from: was.path, to: entry.path });
			for (const [path, kind] of [...local]) {
				if (path !== was.path && !under(path, was.path)) continue;
				local.delete(path);
				local.set(entry.path + path.slice(was.path.length), kind);
			}
		}
	}

	for (const entry of remote) {
		const was = recorded.get(entry.id);
		const here = local.get(entry.path);
		if (!here) {
			if (was && movedTo.has(entry.id)) remoteMoves.push({ do: 'moveRemote', entry, to: movedTo.get(entry.id)! });
			else if (was) remoteRemovals.push({ do: 'removeRemote', entry });
			else (entry.kind === 'folder' ? fetches : rest).push({ do: 'fetch', entry });
			continue;
		}
		if ((here === 'dir') !== (entry.kind === 'folder')) continue;
		if (entry.kind === 'folder') rest.push({ do: 'record', entry });
		else if (entry.kind === 'doc') rest.push({ do: 'bind', entry });
		else {
			const hash = localHashes.get(entry.path);
			// a remote that gives no hash cannot tell a changed file from an unchanged one
			if (hash === entry.hash || (entry.hash === undefined && was)) rest.push({ do: 'record', entry });
			else if (was?.hash !== undefined && was.hash === hash) rest.push({ do: 'fetch', entry });
			else if (was?.hash !== undefined && was.hash === entry.hash) uploads.push({ do: 'upload', path: entry.path, kind: 'file' });
			else rest.push({ do: 'fetch', entry, keepLocal: true });
		}
	}

	const recordedPaths = new Set([...recorded.entries()].filter(([id]) => !remote.some((e) => e.id === id)).map(([, r]) => r.path));
	const gone: string[] = [];
	const paths = [...local.keys()].filter((path) => !remotePaths.has(path)).sort();
	for (const path of paths) {
		if (gone.some((dir) => under(path, dir))) continue;
		const kind = local.get(path)!;
		const wasSynced = recordedPaths.has(path);
		if (kind === 'dir') {
			const keeps = [...local.keys()].some((p) => under(p, path) && (remotePaths.has(p) || !recordedPaths.has(p) || changedLocally.has(p)));
			if (wasSynced && !keeps) {
				gone.push(path);
				removals.push({ do: 'removeLocal', path });
			} else if (!wasSynced) uploads.push({ do: 'upload', path, kind: 'dir' });
			continue;
		}
		if (input.movedLocally?.has(path)) continue;
		if (wasSynced && !changedLocally.has(path)) removals.push({ do: 'removeLocal', path });
		else uploads.push({ do: 'upload', path, kind: 'file' });
	}
	return [...moves, ...fetches, ...rest, ...uploads, ...remoteMoves, ...removals, ...remoteRemovals];
}
