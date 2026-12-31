import type { MirrorRemote } from './mirrorRemote';

/** what the remote has; `refused` are the files too large for it */
export type SharedPaths = { paths: ReadonlySet<string>; refused: ReadonlySet<string>; readOnly: boolean };

/** tells the window what the remote has, once for all the changes of one turn; offline, the last report stands */
export class SharedPathsReport {
	private readonly refused = new Set<string>();
	private waiting = false;
	private closed = false;

	constructor(
		private readonly remote: MirrorRemote,
		private readonly publish: (shared: SharedPaths | null) => void
	) {}

	/** whether the remote refuses a file for its size */
	tooLarge(rel: string, size: number): boolean {
		if (size <= this.remote.maxFileBytes) this.refused.delete(rel);
		else this.refused.add(rel);
		return this.refused.has(rel);
	}

	update(): void {
		if (this.waiting) return;
		this.waiting = true;
		queueMicrotask(() => {
			this.waiting = false;
			if (this.closed || !this.remote.online) return;
			const paths = new Set(this.remote.entries().map((entry) => entry.path));
			this.publish({ paths, refused: new Set(this.refused), readOnly: this.remote.readOnly });
		});
	}

	close(): void {
		this.closed = true;
		this.publish(null);
	}
}
