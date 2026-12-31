// Relay transport: a WebSocket that speaks sealed binary frames plus plaintext relay notices.
// Endpoint-agnostic on purpose — the session layer never knows whether the far side is the
// local Node relay, the Cloudflare DO, or (in tests) an in-process fake.

import { PONG, type ConnectionWatch } from './connectionWatch';
import { parseRelayNotice, type RelayNotice } from './protocol';

export type TransportStatus = 'connecting' | 'connected' | 'disconnected' | 'closed';

export type Transport = {
	/** ArrayBuffer-backed: a SharedArrayBuffer-backed view is not a valid BufferSource for send() */
	send(frame: Uint8Array<ArrayBuffer>): void;
	close(): void;
	/** fromHost = the relay stamped this frame as coming from the authenticated host socket. */
	onMessage: ((frame: Uint8Array, fromHost: boolean) => void) | null;
	onNotice: ((n: RelayNotice) => void) | null;
	onStatus: ((s: TransportStatus, detail?: string) => void) | null;
};

/** ws(s):// -> http(s):// for the relay's REST half. */
export function relayHttpUrl(wsUrl: string): string {
	return wsUrl.replace(/^ws/i, 'http');
}

/** registers the room with the relay. The proof is pre-hashed; the raw host key rides along so the
 *  relay can store only its hash yet still prove a recreate came from the real host. */
export async function createRelaySession(wsUrl: string, body: { room: string; proofHash: string; hostKey: string }): Promise<void> {
	const res = await fetch(`${relayHttpUrl(wsUrl).replace(/\/+$/, '')}/session`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (res.status === 409) throw new Error('relay-room-conflict');
	if (res.status !== 201) throw new Error(`relay refused the session (${res.status})`);
}

// 4000 to 4999 are the relay refusing on purpose; anything else is the network
function fatalClose(code: number): boolean {
	return code >= 4000 && code <= 4999;
}
const MAX_BACKOFF_MS = 15_000;

export class RelayTransport implements Transport {
	onMessage: ((frame: Uint8Array, fromHost: boolean) => void) | null = null;
	onNotice: ((n: RelayNotice) => void) | null = null;
	onStatus: ((s: TransportStatus, detail?: string) => void) | null = null;

	private ws: WebSocket | null = null;
	private closed = false;
	private attempt = 0;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(
		private readonly url: string,
		private roomId: string,
		private joinProof: string,
		private readonly hostKey?: string,
		/** set where the server answers pings, as the shared projects server does */
		private readonly watch?: ConnectionWatch
	) {}

	connect(): void {
		if (this.closed) return;
		this.onStatus?.('connecting');
		const base = this.url.replace(/\/+$/, '');
		// secrets ride the Sec-WebSocket-Protocol header, not the URL, so proxies/CDNs don't log
		// them in the request line. hex values are valid subprotocol tokens.
		const protocols = this.hostKey ? [this.joinProof, this.hostKey] : [this.joinProof];
		let ws: WebSocket;
		try {
			ws = new WebSocket(`${base}/session/${this.roomId}`, protocols);
		} catch {
			this.scheduleRetry();
			return;
		}
		ws.binaryType = 'arraybuffer';
		this.ws = ws;
		this.watch?.open(() => this.lost(ws));
		ws.onopen = () => {
			if (this.ws !== ws) return;
			this.attempt = 0;
			this.onStatus?.('connected');
			this.watch?.start(ws, () => this.lost(ws));
		};
		ws.onmessage = (ev) => {
			if (this.ws !== ws) return;
			if (ev.data === PONG) this.watch?.answered();
			else if (typeof ev.data === 'string') {
				const n = parseRelayNotice(ev.data);
				if (n) this.onNotice?.(n);
			} else {
				// [1-byte origin marker][sealed frame]
				const buf = new Uint8Array(ev.data as ArrayBuffer);
				if (buf.byteLength >= 1) this.onMessage?.(buf.subarray(1), buf[0] === 1);
			}
		};
		ws.onclose = (ev) => {
			if (this.ws !== ws) return;
			if (!this.closed && fatalClose(ev.code)) {
				this.ws = null;
				this.watch?.stop();
				this.closed = true;
				this.onStatus?.('closed', String(ev.code));
				return;
			}
			this.lost(ws);
		};
		// onclose fires after onerror; retry handling lives there
		ws.onerror = () => {};
	}

	private lost(ws: WebSocket): void {
		if (this.ws !== ws) return;
		this.ws = null;
		this.watch?.stop();
		ws.close();
		if (this.closed) return;
		this.onStatus?.('disconnected');
		this.scheduleRetry();
	}

	/** leave this room's socket for another room's */
	move(roomId: string, joinProof: string): void {
		this.roomId = roomId;
		this.joinProof = joinProof;
		const old = this.ws;
		this.ws = null;
		this.watch?.stop();
		old?.close();
		if (this.retryTimer) clearTimeout(this.retryTimer);
		this.retryTimer = null;
		this.connect();
	}

	private scheduleRetry(): void {
		if (this.closed || this.retryTimer) return;
		const delay = Math.min(1000 * 2 ** this.attempt++, MAX_BACKOFF_MS);
		this.retryTimer = setTimeout(() => {
			this.retryTimer = null;
			this.connect();
		}, delay);
	}

	send(frame: Uint8Array<ArrayBuffer>): void {
		// drops while disconnected are fine: the session re-runs its sync handshake on reconnect
		if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(frame);
	}

	close(): void {
		this.closed = true;
		if (this.retryTimer) clearTimeout(this.retryTimer);
		this.retryTimer = null;
		this.watch?.stop();
		this.ws?.close();
		this.ws = null;
	}
}
