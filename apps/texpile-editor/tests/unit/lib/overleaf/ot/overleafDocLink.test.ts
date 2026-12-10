import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { OverleafDocLink, type OverleafDocLinkOptions } from '$lib/overleaf/ot/overleafDocLink';
import { FakeOverleafServer, type FakeSocket } from './fakeOverleafServer';

const DOC = 'doc1';
const LINK = Symbol('overleaf');

type Client = { ytext: Y.Text; link: OverleafDocLink; socket: FakeSocket; conflicts: string[]; reconnecting: boolean };

function seeded(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function connect(server: FakeOverleafServer, reconnectAfter?: () => number, extra: Partial<OverleafDocLinkOptions> = {}): Client {
	const ytext = new Y.Doc().getText('t');
	const socket = server.connect();
	const client = { ytext, socket, conflicts: [] as string[], reconnecting: false } as Client;
	const reconnect = () => {
		if (client.reconnecting || reconnectAfter === undefined) return;
		client.reconnecting = true;
		setTimeout(() => {
			client.reconnecting = false;
			client.socket = server.connect();
			client.link.rejoin(client.socket).catch(reconnect);
		}, reconnectAfter());
	};
	client.link = new OverleafDocLink({
		ytext,
		docId: DOC,
		socket,
		origin: LINK,
		flushDelayMs: 5,
		onConflict: (text) => client.conflicts.push(text),
		onError: reconnect,
		...extra
	});
	return client;
}

function type(client: Client, edit: (t: Y.Text) => void): void {
	client.ytext.doc!.transact(() => edit(client.ytext), 'user');
}

// runs the clock until the promise settles
async function until<T>(promise: Promise<T>): Promise<T> {
	let done = false;
	const watched = promise.finally(() => (done = true));
	for (let k = 0; k < 100 && !done; k++) await vi.advanceTimersByTimeAsync(5);
	return watched;
}

async function settle(server: FakeOverleafServer, clients: Client[]): Promise<void> {
	for (let k = 0; k < 400; k++) {
		await vi.advanceTimersByTimeAsync(50);
		if (server.idle && clients.every((c) => c.link.synced && c.link.version === server.version)) return;
	}
	throw new Error('the links did not settle');
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

it('converges with the server under random concurrent edits, delays and dropped connections', async () => {
	for (const seed of [1, 2, 3, 4, 5, 6]) {
		const random = seeded(seed);
		const int = (n: number) => Math.floor(random() * n);
		const server = new FakeOverleafServer(DOC, 'Hello world\n'.repeat(8), random, 30);
		const clients = [0, 1, 2].map(() => connect(server, () => 20 + int(200)));
		await until(Promise.all(clients.map((c) => c.link.join())));
		const pieces = ['a', 'xyz', 'é', '中文', ' ', '\n', '😀', '\r\n'];
		for (let step = 0; step < 500; step++) {
			const client = clients[int(clients.length)];
			const length = client.ytext.length;
			type(client, (t) => {
				const at = int(length + 1);
				const cut = Math.min(int(5), length - at);
				if (random() < 0.5) t.delete(at, cut);
				if (random() < 0.7) t.insert(at, pieces[int(pieces.length)]);
			});
			if (random() < 0.015) client.socket.kill(random() < 0.5);
			await vi.advanceTimersByTimeAsync(int(25));
		}
		await settle(server, clients);
		for (const client of clients) {
			expect(client.ytext.toString()).toBe(server.text);
			expect(client.link.serverText).toBe(server.text);
			expect(client.conflicts).toEqual([]);
		}
		expect(server.text.length).toBeGreaterThan(40);
		expect(server.text).not.toMatch(/[\uD800-\uDFFF\r]/);
		expect(server.errors).toEqual([]);
	}
});

it('sends an op once whether the drop lost it, or came after the server applied it or queued it', async () => {
	for (const when of ['lost', 'applied', 'queued'] as const) {
		const server = new FakeOverleafServer(DOC, 'base', () => 0.5, 10);
		const [a, b] = [connect(server), connect(server)];
		await until(Promise.all([a.link.join(), b.link.join()]));
		if (when === 'queued') server.hold();
		type(a, (t) => t.insert(4, ' typed'));
		await vi.advanceTimersByTimeAsync(when === 'lost' ? 6 : 12);
		a.socket.kill(when === 'lost');
		type(b, (t) => t.insert(0, '>'));
		await vi.advanceTimersByTimeAsync(40);
		a.socket = server.connect();
		await until(a.link.rejoin(a.socket));
		if (when === 'queued') server.release();
		await settle(server, [a, b]);
		expect([when, server.text]).toEqual([when, '>base typed']);
		expect(a.ytext.toString()).toBe('>base typed');
		expect(b.ytext.toString()).toBe('>base typed');
	}
});

it('merges edits from both sides when the catch-up is out of reach, and keeps the server text on a conflict', async () => {
	const server = new FakeOverleafServer(DOC, 'one two three four', Math.random, 5);
	const [a, b] = [connect(server), connect(server)];
	await until(Promise.all([a.link.join(), b.link.join()]));
	server.keptOps = 0;
	a.socket.kill();
	type(a, (t) => t.insert(0, 'zero '));
	type(b, (t) => t.insert(t.length, ' five'));
	await settle(server, [b]);
	a.socket = server.connect();
	await until(a.link.rejoin(a.socket));
	await settle(server, [a, b]);
	expect(a.ytext.toString()).toBe('zero one two three four five');
	expect(server.text).toBe('zero one two three four five');

	a.socket.kill();
	type(a, (t) => t.delete(5, 3));
	type(a, (t) => t.insert(5, 'uno'));
	type(b, (t) => t.delete(5, 3));
	type(b, (t) => t.insert(5, 'eins'));
	await settle(server, [b]);
	a.socket = server.connect();
	await until(a.link.rejoin(a.socket));
	await settle(server, [a, b]);
	expect(a.conflicts).toEqual(['zero uno two three four five']);
	expect(a.ytext.toString()).toBe('zero eins two three four five');
});

it('takes back an update the server sent out and then dropped, so the edit typed beside it stays', async () => {
	const server = new FakeOverleafServer(DOC, 'base', () => 0.5, 10);
	const a = connect(server, () => 50);
	await until(a.link.join());
	type(a, (t) => t.insert(0, 'during '));
	server.phantom([{ p: 0, i: 'bad' }]);
	await settle(server, [a]);
	expect(a.conflicts).toEqual([]);
	expect(server.text).toBe('during base');
	expect(a.ytext.toString()).toBe('during base');
});

it('stores an emoji and a carriage return the way the server would, on both sides', async () => {
	const server = new FakeOverleafServer(DOC, '', Math.random, 5);
	const rewrites: string[][] = [];
	const a = connect(server, undefined, { onRewrite: (kinds) => rewrites.push(kinds) });
	await until(a.link.join());
	type(a, (t) => t.insert(0, 'a😀b\r\nc'));
	await settle(server, [a]);
	expect(a.ytext.toString()).toBe('a��b\nc');
	expect(server.text).toBe('a��b\nc');
	expect(rewrites).toEqual([['astral', 'carriage-return']]);
});

it("sends a Reject's words untracked though the editor writes them as a smaller edit", async () => {
	const server = new FakeOverleafServer(DOC, 'can start.', () => 0.5, 10);
	const a = connect(server, undefined, { tracked: () => true, userId: 'u1' });
	await until(a.link.join());
	type(a, (t) => {
		t.delete(5, 4);
		t.insert(5, 'top');
	});
	const ids = a.link.ranges.changes.map((change) => change.id);
	expect(ids.length).toBe(2);
	a.link.sendUntracked('tart', ids);
	type(a, (t) => {
		t.delete(6, 2);
		t.insert(6, 'art');
	});
	expect(a.link.ranges.changes.map((change) => change.op)).toEqual([
		{ p: 9, d: 'tart' },
		{ p: 5, i: 't' }
	]);
	await settle(server, [a]);
	expect(server.text).toBe('can start.');
});
