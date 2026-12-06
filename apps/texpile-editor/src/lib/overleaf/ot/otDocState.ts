import { applyOtOp, composeOtOps, invertOtOp, sameOtOp, type OtOp } from './otOp';
import { transformOtPair } from './otTransform';
import type { OverleafOutgoingUpdate, OverleafUpdate } from './overleafSocket';
import { newTrackSeed } from './randomHex';
import { TrackSeed } from './trackedRanges';

export type ReceivedUpdate =
	/** someone else's op, rewritten to apply to the local text */
	| { kind: 'remote'; op: OtOp }
	| { kind: 'acked' }
	| { kind: 'stale' }
	/** versions are missing in between; catch up before reading more */
	| { kind: 'gap' };

type LastUpdate = {
	update: OverleafUpdate;
	own: boolean;
	/** the state before a remote update and the op it made on the local text, while nothing else changed */
	before?: { serverText: string; inflight: OtOp | null; queue: PendingSegment[]; applied: OtOp };
};

/** whether an update is marked as a tracked change: `auto` follows the project's setting */
export type OtTracking = 'auto' | 'tracked' | 'untracked';

/** local edits that go out as one update */
type PendingSegment = { op: OtOp; tracking: OtTracking; ids: TrackSeed };

/** one doc's OT client: the server text at `version`, one op in flight and the local edits made since */
export class OtDocState {
	inflight: OtOp | null = null;
	inflightTracking: OtTracking = 'auto';
	inflightSeed = '';
	// local edits made since, in order; neighbours of one kind are one op
	private queue: PendingSegment[] = [];
	// every connection the inflight op went out on; an update from one of them is that op coming back
	private inflightSources: string[] = [];
	// the last update applied: on a hash or size error the server sends the update out and then drops it
	private last: LastUpdate | null = null;

	constructor(
		public serverText: string,
		public version: number
	) {}

	/** every local edit made since the inflight op, as one op */
	get pending(): OtOp | null {
		if (!this.queue.length) return null;
		return this.queue.slice(1).reduce((all, segment) => composeOtOps(all, segment.op), this.queue[0].op);
	}

	get synced(): boolean {
		return !this.inflight && !this.pending?.length;
	}

	get segments(): readonly PendingSegment[] {
		return this.queue;
	}

	/** queues a local edit; the result names the tracked changes it makes */
	submit(op: OtOp, tracking: OtTracking = 'auto'): TrackSeed | null {
		if (!op.length) return null;
		let last = this.queue[this.queue.length - 1];
		if (last && last.tracking === tracking) last.op = composeOtOps(last.op, op);
		else this.queue.push((last = { op, tracking, ids: new TrackSeed(newTrackSeed()) }));
		if (this.last) this.last.before = undefined;
		return last.ids;
	}

	/** the update to send on connection `source`: the inflight op again after a reconnect, else the pending one */
	nextUpdate(docId: string, source: string): OverleafOutgoingUpdate | null {
		if (this.inflight && this.inflightSources.includes(source)) return null;
		// an op the others deleted away is nothing to resend
		if (this.inflight && this.inflight.length === 0) this.dropInflight();
		if (!this.inflight) {
			// the server refuses an empty op by dropping the connection
			while (this.queue.length && this.queue[0].op.length === 0) this.queue.shift();
			const next = this.queue.shift();
			if (!next) return null;
			this.inflight = next.op;
			this.inflightTracking = next.tracking;
			this.inflightSeed = next.ids.seed;
			if (this.last) this.last.before = undefined;
		}
		const update: OverleafOutgoingUpdate = { doc: docId, op: this.inflight, v: this.version };
		if (this.inflightSources.length) update.dupIfSource = [...this.inflightSources];
		this.inflightSources.push(source);
		return update;
	}

	receive(update: OverleafUpdate): ReceivedUpdate {
		const v = typeof update.v === 'number' ? update.v : this.version;
		if (v < this.version) return { kind: 'stale' };
		if (v > this.version) return { kind: 'gap' };
		if (!update.op) {
			if (!this.inflight) return { kind: 'gap' };
			return this.acknowledge(this.inflight);
		}
		const source = update.meta?.source;
		if (this.inflight && source && this.inflightSources.includes(source)) return this.acknowledge(update.op);

		const before = { serverText: this.serverText, inflight: this.inflight, queue: this.queue.map((s) => ({ ...s })) };
		let remote = update.op;
		if (this.inflight) [this.inflight, remote] = transformOtPair(this.inflight, remote);
		for (const segment of this.queue) [segment.op, remote] = transformOtPair(segment.op, remote);
		this.serverText = applyOtOp(this.serverText, update.op);
		this.version++;
		this.last = { update: { ...update, v }, own: false, before: { ...before, applied: remote } };
		return { kind: 'remote', op: remote };
	}

	/** the version of the last update applied when it was someone else's, so a catch-up can check it was kept */
	get lastRemoteVersion(): number | null {
		return this.last && !this.last.own && this.last.update.v === this.version - 1 ? this.last.update.v : null;
	}

	/** whether the server kept the last remote update, by what it logged at that version */
	keptLast(logged: OverleafUpdate | undefined): boolean {
		const last = this.last?.update;
		return !!last && !!logged?.op && logged.v === last.v && logged.meta?.source === last.meta?.source && sameOtOp(logged.op, last.op!);
	}

	/** takes back the last remote update; the op that does so on the local text, or null when local edits or a
	 *  send came after it */
	dropLast(): OtOp | null {
		const before = this.last?.before;
		if (!before || this.lastRemoteVersion === null) return null;
		this.serverText = before.serverText;
		this.inflight = before.inflight;
		this.queue = before.queue;
		this.version--;
		this.last = null;
		return invertOtOp(before.applied);
	}

	/** whether the inflight op still applies to the server text, so resending it cannot be refused */
	inflightApplies(): boolean {
		if (!this.inflight) return true;
		try {
			applyOtOp(this.serverText, this.inflight);
			return true;
		} catch {
			return false;
		}
	}

	private acknowledge(applied: OtOp): ReceivedUpdate {
		this.serverText = applyOtOp(this.serverText, applied);
		this.last = { update: { op: applied, v: this.version }, own: true };
		this.version++;
		this.dropInflight();
		return { kind: 'acked' };
	}

	private dropInflight(): void {
		this.inflight = null;
		this.inflightSources = [];
		if (this.last) this.last.before = undefined;
	}
}
