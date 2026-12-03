import { OverleafWebSocket } from './network/overleafWebSocket';
import { fetchOverleaf, overleafPartition, readServer } from './overleafSession';

type EventSink = (name: string, args: unknown[]) => void;

// socket.io 0.9 frames are `type:id:endpoint:data`
const FRAME = /^(\d):([^:]*):([^:]*):?([\s\S]*)$/;
const ACK_TIMEOUT_MS = 30_000;

async function cookieHeader(server: string, extra: Map<string, string>): Promise<string> {
	const jar = new Map<string, string>();
	for (const c of await overleafPartition().cookies.get({ url: server })) jar.set(c.name, c.value);
	for (const [k, v] of extra) jar.set(k, v);
	return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
}

/** one websocket of Overleaf's realtime server */
export class OverleafSocket {
	private acks = new Map<number, (args: unknown[]) => void>();
	private nextAckId = 1;
	private reason: string | null = null;
	private silence: ReturnType<typeof setTimeout> | null = null;

	private constructor(
		private socket: OverleafWebSocket,
		private sink: EventSink,
		private readonly heartbeatMs: number
	) {
		this.watch();
		this.socket.onmessage = (text) => {
			this.watch();
			this.receive(text);
		};
		this.socket.onclose = () => this.fail('closed');
		this.socket.start();
	}

	static async open(projectId: string, sink: EventSink): Promise<OverleafSocket> {
		const server = readServer();
		const query = `projectId=${encodeURIComponent(projectId)}`;
		const pinned = new Map<string, string>();
		let handshake: Response;
		try {
			handshake = await fetchOverleaf(`${server}/socket.io/1/?${query}&t=${Date.now()}`);
		} catch {
			throw new Error('network');
		}
		for (const line of handshake.headers.getSetCookie()) {
			const pair = line.split(';')[0];
			const eq = pair.indexOf('=');
			if (eq > 0) pinned.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
		}
		if (handshake.status === 401 || handshake.status === 403 || (handshake.status >= 300 && handshake.status < 400)) {
			throw new Error('signed-out');
		}
		if (!handshake.ok) throw new Error(handshake.status >= 500 ? 'server' : 'network');
		const [sid, heartbeat, , transports] = (await handshake.text()).split(':');
		if (!sid || !transports?.split(',').includes('websocket')) throw new Error('server');
		const socket = await OverleafWebSocket.open(`${server.replace(/^http/, 'ws')}/socket.io/1/websocket/${sid}?${query}`, {
			Cookie: await cookieHeader(server, pinned),
			Origin: server
		});
		return new OverleafSocket(socket, sink, (Number(heartbeat) || 60) * 1000);
	}

	emit(name: string, args: unknown[]): Promise<unknown[]> {
		if (this.reason) return Promise.reject(new Error('network'));
		const id = this.nextAckId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.acks.delete(id);
				reject(new Error('network'));
			}, ACK_TIMEOUT_MS);
			this.acks.set(id, ([error, ...rest]) => {
				clearTimeout(timer);
				if (error) reject(new Error(typeof error === 'string' ? error : JSON.stringify(error)));
				else resolve(rest);
			});
			this.socket.send(`5:${id}+::${JSON.stringify({ name, args })}`);
		});
	}

	close(): void {
		this.fail('closed');
		this.socket.close();
	}

	// a network that drops without a close leaves the socket open; the server's heartbeat stopping is the tell
	private watch(): void {
		if (this.silence) clearTimeout(this.silence);
		this.silence = setTimeout(() => {
			this.fail('timeout');
			this.socket.close();
		}, this.heartbeatMs + 10_000);
	}

	private fail(reason: string): void {
		if (this.reason) return;
		this.reason = reason;
		if (this.silence) clearTimeout(this.silence);
		for (const ack of this.acks.values()) ack(['network']);
		this.acks.clear();
		this.sink('disconnect', [reason]);
	}

	private receive(frame: string): void {
		const match = frame.match(FRAME);
		if (!match) return;
		const [, type, , , data] = match;
		switch (type) {
			case '0':
				this.fail('server closed');
				break;
			case '2':
				if (this.socket.open) this.socket.send('2::');
				break;
			case '5': {
				const { name, args } = JSON.parse(data) as { name: string; args?: unknown[] };
				this.sink(name, args ?? []);
				break;
			}
			case '6': {
				const plus = data.indexOf('+');
				const id = Number(plus === -1 ? data : data.slice(0, plus));
				const args = plus === -1 ? [] : (JSON.parse(data.slice(plus + 1)) as unknown[]);
				this.acks.get(id)?.(args);
				this.acks.delete(id);
				break;
			}
			case '7':
				this.fail(`socket error: ${data}`);
				break;
		}
	}
}
