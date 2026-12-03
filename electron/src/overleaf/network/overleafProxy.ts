import net from 'node:net';
import tls from 'node:tls';
import { parseProxyList, type ProxyHop } from './overleafProxyList';
import { overleafPartition } from '../overleafSession';

const CONNECT_TIMEOUT_MS = 20_000;

/** the hops Chromium would take for the url, in order; the socket tries them the same way */
export async function resolveHops(url: string): Promise<ProxyHop[]> {
	return parseProxyList(await overleafPartition().resolveProxy(url));
}

export function readHead(socket: net.Socket): Promise<{ head: string; rest: Buffer }> {
	return new Promise((resolve, reject) => {
		let buffered = Buffer.alloc(0);
		const timer = setTimeout(() => fail(new Error('network')), CONNECT_TIMEOUT_MS);
		function done(result: { head: string; rest: Buffer }) {
			clear();
			resolve(result);
		}
		function fail(err: Error) {
			clear();
			socket.destroy();
			reject(err);
		}
		function clear() {
			clearTimeout(timer);
			socket.off('data', onData);
			socket.off('error', fail);
			socket.off('close', onClose);
			socket.pause();
		}
		function onClose() {
			fail(new Error('network'));
		}
		function onData(chunk: Buffer) {
			buffered = Buffer.concat([buffered, chunk]);
			const end = buffered.indexOf('\r\n\r\n');
			if (end !== -1) done({ head: buffered.subarray(0, end).toString('latin1'), rest: buffered.subarray(end + 4) });
		}
		socket.on('data', onData);
		socket.resume();
		socket.once('error', fail);
		socket.once('close', onClose);
	});
}

function dial(host: string, port: number, secure: boolean, servername?: string): Promise<net.Socket> {
	return new Promise((resolve, reject) => {
		const socket = secure
			? tls.connect({ host, port, servername: servername ?? host, ALPNProtocols: ['http/1.1'] })
			: net.connect({ host, port });
		socket.setTimeout(CONNECT_TIMEOUT_MS, () => socket.destroy(new Error('network')));
		socket.once(secure ? 'secureConnect' : 'connect', () => {
			socket.setTimeout(0);
			socket.off('error', reject);
			resolve(socket);
		});
		socket.once('error', reject);
	});
}

async function tunnel(hop: Extract<ProxyHop, { kind: 'proxy' }>, host: string, port: number): Promise<net.Socket> {
	const socket = await dial(hop.host, hop.port, hop.tls);
	const target = host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
	socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\nProxy-Connection: keep-alive\r\n\r\n`);
	const { head, rest } = await readHead(socket);
	if (!/^HTTP\/1\.[01] 2\d\d/.test(head)) {
		socket.destroy();
		throw new Error(/^HTTP\/1\.[01] 407/.test(head) ? 'proxy-auth' : 'network');
	}
	if (rest.length) socket.unshift(rest);
	return socket;
}

/** a connected socket to host:port through the first hop that works; a TLS target is secured on top of the tunnel */
export async function openThrough(hops: ProxyHop[], host: string, port: number, secure: boolean): Promise<net.Socket> {
	const usable = hops.filter((h) => h.kind !== 'socks');
	if (!usable.length) throw new Error(hops.length ? 'proxy-unsupported' : 'network');
	let failure: unknown;
	for (const hop of usable) {
		try {
			if (hop.kind === 'direct') return await dial(host, port, secure);
			const raw = await tunnel(hop, host, port);
			if (!secure) return raw;
			raw.resume();
			return await new Promise<net.Socket>((resolve, reject) => {
				const secured = tls.connect({ socket: raw, servername: host, ALPNProtocols: ['http/1.1'] });
				secured.once('secureConnect', () => resolve(secured));
				secured.once('error', reject);
			});
		} catch (err) {
			failure = err;
		}
	}
	throw failure instanceof Error ? failure : new Error('network');
}
