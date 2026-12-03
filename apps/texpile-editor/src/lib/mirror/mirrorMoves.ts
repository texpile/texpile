export type MovedOut = { id: string; path: string; key: string };
export type MovedIn = { path: string; keys: string[] };

function nameOf(path: string): string {
	return path.slice(path.lastIndexOf('/') + 1);
}

/** a file that left one path and an identical one that appeared at another is a move; a same name wins among equals */
export function pairMoves(out: MovedOut[], into: MovedIn[]): Map<string, string> {
	const moved = new Map<string, string>();
	const free = [...into];
	for (const sameName of [true, false]) {
		for (const gone of out) {
			if ([...moved.values()].includes(gone.id)) continue;
			const at = free.findIndex((entry) => entry.keys.includes(gone.key) && (!sameName || nameOf(entry.path) === nameOf(gone.path)));
			if (at === -1) continue;
			moved.set(free[at].path, gone.id);
			free.splice(at, 1);
		}
	}
	return moved;
}
