export const PING = 'ping';
export const PONG = 'pong';
const PING_EVERY_MS = 10_000;
// a file on a slow line holds the answer up behind it
const MISSED_WHILE_BUSY = 6;
const REOPEN_MS = 15_000;

/** notices a connection that silently carries nothing, which the browser reports only after minutes */
export class ConnectionWatch {
	private timer: ReturnType<typeof setInterval> | null = null;
	private opening: ReturnType<typeof setTimeout> | null = null;
	private opened = false;
	private missed = 0;
	// a server from before pings never answers, and the first answer waits behind the whole project
	private answers = false;

	/** `receiving` tells whether a file is on its way here */
	constructor(private readonly receiving: () => boolean) {}

	/** gives up on a reconnect that gets no answer; the first join may wait for a whole project to load */
	open(dead: () => void): void {
		this.stop();
		if (this.opened) this.opening = setTimeout(dead, REOPEN_MS);
	}

	start(ws: WebSocket, dead: () => void): void {
		this.stop();
		this.opened = true;
		this.answers = false;
		const tick = () => {
			const busy = ws.bufferedAmount > 0 || this.receiving();
			if (this.answers && this.missed >= (busy ? MISSED_WHILE_BUSY : 1)) dead();
			else {
				this.missed++;
				ws.send(PING);
			}
		};
		this.timer = setInterval(tick, PING_EVERY_MS);
		tick();
	}

	answered(): void {
		this.answers = true;
		this.missed = 0;
	}

	stop(): void {
		if (this.timer) clearInterval(this.timer);
		if (this.opening) clearTimeout(this.opening);
		this.timer = null;
		this.opening = null;
		this.missed = 0;
	}
}
