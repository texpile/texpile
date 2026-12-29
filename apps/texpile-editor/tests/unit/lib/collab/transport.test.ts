import { it, expect, vi, afterEach } from 'vitest';
import { ConnectionWatch } from '$lib/collab/connectionWatch';
import { RelayTransport } from '$lib/collab/transport';

class FakeSocket {
	static opened: FakeSocket[] = [];
	static OPEN = 1;
	binaryType = '';
	readyState = 0;
	onopen: (() => void) | null = null;
	onmessage: ((ev: { data: unknown }) => void) | null = null;
	onclose: ((ev: { code: number }) => void) | null = null;
	onerror: (() => void) | null = null;
	constructor() {
		FakeSocket.opened.push(this);
	}
	bufferedAmount = 0;
	send() {}
	close() {}
}

afterEach(() => {
	vi.useRealTimers();
	FakeSocket.opened = [];
});

it('retries a network drop but not a close code the relay chose', () => {
	vi.useFakeTimers();
	vi.stubGlobal('WebSocket', FakeSocket);
	const transport = new RelayTransport('ws://relay', 'room', 'proof');
	const seen: string[] = [];
	transport.onStatus = (s, detail) => seen.push(detail ? `${s}:${detail}` : s);
	transport.connect();
	FakeSocket.opened[0].onclose?.({ code: 1006 });
	vi.advanceTimersByTime(1500);
	expect(FakeSocket.opened).toHaveLength(2);
	FakeSocket.opened[1].onclose?.({ code: 4011 });
	vi.advanceTimersByTime(60_000);
	expect(FakeSocket.opened).toHaveLength(2);
	expect(seen).toEqual(['connecting', 'disconnected', 'connecting', 'closed:4011']);
	vi.unstubAllGlobals();
});

it('drops a connection that stops answering, and waits longer while a file comes in', () => {
	vi.useFakeTimers();
	vi.stubGlobal('WebSocket', FakeSocket);
	let receiving = false;
	const transport = new RelayTransport('ws://server', 'room', 'proof', undefined, new ConnectionWatch(() => receiving));
	const seen: string[] = [];
	transport.onStatus = (s) => seen.push(s);
	transport.connect();
	const [ws] = FakeSocket.opened;
	ws.onopen?.();
	vi.advanceTimersByTime(60_000);
	expect(seen).toEqual(['connecting', 'connected']);
	ws.onmessage?.({ data: 'pong' });
	receiving = true;
	vi.advanceTimersByTime(40_000);
	expect(seen).toHaveLength(2);
	receiving = false;
	vi.advanceTimersByTime(10_000);
	expect(seen).toEqual(['connecting', 'connected', 'disconnected']);
	transport.close();
	vi.unstubAllGlobals();
});
