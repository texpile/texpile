import type * as Y from 'yjs';
import { EXTERNAL_LOG_ORIGIN } from '$lib/comments/logOrigins';

function carry(delta: { insert?: unknown; retain?: number; delete?: number }[], to: Y.Array<string>): void {
	let at = 0;
	for (const part of delta) {
		if (part.retain) at += part.retain;
		else if (part.delete) to.delete(at, part.delete);
		else if (Array.isArray(part.insert)) {
			to.insert(at, part.insert as string[]);
			at += part.insert.length;
		}
	}
}

/** keeps the folder's comment log and the session's equal, each change carried over as it happens */
export class CommentLogBridge {
	private applying = false;

	constructor(
		private readonly local: Y.Array<string>,
		private readonly remote: Y.Array<string>
	) {
		this.join();
		local.observe(this.fromLocal);
		remote.observe(this.fromRemote);
	}

	close(): void {
		this.local.unobserve(this.fromLocal);
		this.remote.unobserve(this.fromRemote);
	}

	// the session's lines in the session's order, then the folder's own that the session has not got
	private join(): void {
		const have = new Map<string, number>();
		for (const line of this.remote.toArray()) have.set(line, (have.get(line) ?? 0) + 1);
		const own: string[] = [];
		for (const line of this.local.toArray()) {
			const left = have.get(line) ?? 0;
			if (left > 0) have.set(line, left - 1);
			else own.push(line);
		}
		const target = [...this.remote.toArray(), ...own];
		this.applying = true;
		try {
			if (own.length) this.remote.doc!.transact(() => this.remote.push(own));
			if (this.local.toArray().join('\n') !== target.join('\n')) {
				this.local.doc!.transact(() => {
					this.local.delete(0, this.local.length);
					this.local.insert(0, target);
				}, EXTERNAL_LOG_ORIGIN);
			}
		} finally {
			this.applying = false;
		}
	}

	private readonly fromLocal = (event: Y.YArrayEvent<string>): void => {
		if (this.applying) return;
		this.applying = true;
		try {
			this.remote.doc!.transact(() => carry(event.changes.delta, this.remote));
		} finally {
			this.applying = false;
		}
	};

	private readonly fromRemote = (event: Y.YArrayEvent<string>): void => {
		if (this.applying) return;
		this.applying = true;
		try {
			this.local.doc!.transact(() => carry(event.changes.delta, this.local), EXTERNAL_LOG_ORIGIN);
		} finally {
			this.applying = false;
		}
	};
}
