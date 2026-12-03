import type { OtOp } from './otOp';

/** one live connection to a project, as the link needs it */
export type OverleafSocket = {
	/** this connection's id on the server, the `meta.source` of what it sends */
	readonly publicId: string;
	/** resolves with the ack's arguments after the error slot; rejects on an error or a lost connection */
	emit(name: string, args: unknown[]): Promise<unknown[]>;
	/** `otUpdateApplied`, `otUpdateError`, and `disconnect` once the connection is gone */
	on(name: string, handler: (...args: unknown[]) => void): () => void;
};

export type OverleafUpdateMeta = { source?: string; user_id?: string; ts?: number; type?: string; tc?: string };

/** `otUpdateApplied` and a joinDoc catch-up op; without `op` it is the echo of this connection's own update */
export type OverleafUpdate = { doc?: string; op?: OtOp; v: number; meta?: OverleafUpdateMeta };

export type OverleafOutgoingUpdate = { doc: string; op: OtOp; v: number; dupIfSource?: string[]; meta?: { tc: string } };

export type JoinDocReply = { lines: string[]; version: number; ops: OverleafUpdate[]; ranges: unknown; type: string };

export function readJoinDocReply(args: unknown[]): JoinDocReply {
	const [lines, version, ops, ranges, type] = args;
	if (!Array.isArray(lines) || typeof version !== 'number') throw new Error('Overleaf did not send the document.');
	return {
		lines: lines as string[],
		version,
		ops: Array.isArray(ops) ? (ops as OverleafUpdate[]) : [],
		ranges,
		type: typeof type === 'string' ? type : 'sharejs-text-ot'
	};
}
