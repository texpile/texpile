import { createHash, randomBytes } from 'node:crypto';
import type net from 'node:net';
import { openThrough, readHead, resolveHops } from './overleafProxy';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;

/** a text-only client of RFC 6455; Node's global WebSocket cannot take a tunnel */
export class OverleafWebSocket {
	onmessage: (text: string) => void = () => {};
	onclose: () => void = () => {};
	private pending = Buffer.alloc(0);
	private fragments: Buffer[] = [];
	private closed = false;

	private constructor(
		private readonly socket: net.Socket,
		private first: Buffer
	) {}

	/** begins delivering messages, once the handlers are set */
	start(): void {
		this.socket.on('data', (chunk: Buffer) => this.read(chunk));
		this.socket.on('error', () => this.end());
		this.socket.on('close', () => this.end());
		this.socket.resume();
		if (this.first.length) this.read(this.first);
		this.first = Buffer.alloc(0);
	}

	static async open(url: string, headers: Record<string, string>): Promise<OverleafWebSocket> {
		const target = new URL(url);
		const secure = target.protocol === 'wss:';
		const port = Number(target.port) || (secure ? 443 : 80);
		const host = target.hostname.replace(/^\[|\]$/g, '');
		const socket = await openThrough(await resolveHops(url.replace(/^ws/, 'http')), host, port, secure);
		const key = randomBytes(16).toString('base64');
		const lines = [
			`GET ${target.pathname}${target.search} HTTP/1.1`,
			`Host: ${target.host}`,
			'Upgrade: websocket',
			'Connection: Upgrade',
			`Sec-WebSocket-Key: ${key}`,
			'Sec-WebSocket-Version: 13',
			...Object.entries(headers).map(([k, v]) => `${k}: ${v}`)
		];
		socket.write(`${lines.join('\r\n')}\r\n\r\n`);
		const { head, rest } = await readHead(socket);
		const accept = head.match(/^sec-websocket-accept:\s*(.+)$/im)?.[1].trim();
		if (
			!/^HTTP\/1\.1 101/.test(head) ||
			accept !==
				createHash('sha1')
					.update(key + GUID)
					.digest('base64')
		) {
			socket.destroy();
			throw new Error(/^HTTP\/1\.1 40[13]/.test(head) ? 'signed-out' : 'network');
		}
		return new OverleafWebSocket(socket, rest);
	}

	get open(): boolean {
		return !this.closed;
	}

	send(text: string): void {
		if (!this.closed) this.socket.write(frame(0x1, Buffer.from(text)));
	}

	close(): void {
		if (this.closed) return;
		this.socket.write(frame(0x8, Buffer.alloc(0)), () => this.socket.destroy());
		this.end();
	}

	private end(): void {
		if (this.closed) return;
		this.closed = true;
		this.socket.destroy();
		this.onclose();
	}

	private read(chunk: Buffer): void {
		this.pending = Buffer.concat([this.pending, chunk]);
		for (;;) {
			const b = this.pending;
			if (b.length < 2) return;
			const fin = (b[0] & 0x80) !== 0;
			const opcode = b[0] & 0x0f;
			let length = b[1] & 0x7f;
			let offset = 2;
			if (length === 126) {
				if (b.length < 4) return;
				length = b.readUInt16BE(2);
				offset = 4;
			} else if (length === 127) {
				if (b.length < 10) return;
				length = Number(b.readBigUInt64BE(2));
				offset = 10;
			}
			if (length > MAX_MESSAGE_BYTES) return this.end();
			if (b.length < offset + length) return;
			const payload = b.subarray(offset, offset + length);
			this.pending = b.subarray(offset + length);
			this.handle(fin, opcode, payload);
			if (this.closed) return;
		}
	}

	private handle(fin: boolean, opcode: number, payload: Buffer): void {
		if (opcode === 0x8) return this.end();
		if (opcode === 0x9) return void this.socket.write(frame(0xa, payload));
		if (opcode === 0xa) return;
		if (opcode === 0x1 || opcode === 0x0) {
			this.fragments.push(payload);
			if (!fin) return;
			const text = Buffer.concat(this.fragments).toString('utf8');
			this.fragments = [];
			this.onmessage(text);
		}
	}
}

// client frames are always masked
function frame(opcode: number, payload: Buffer): Buffer {
	const mask = randomBytes(4);
	const n = payload.length;
	const header =
		n < 126
			? Buffer.from([0x80 | opcode, 0x80 | n])
			: n < 65536
				? Buffer.from([0x80 | opcode, 0x80 | 126, n >> 8, n & 0xff])
				: Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | 127]), Buffer.alloc(8)]);
	if (n >= 65536) header.writeBigUInt64BE(BigInt(n), 2);
	const masked = Buffer.alloc(n);
	for (let i = 0; i < n; i++) masked[i] = payload[i] ^ mask[i % 4];
	return Buffer.concat([header, mask, masked]);
}
