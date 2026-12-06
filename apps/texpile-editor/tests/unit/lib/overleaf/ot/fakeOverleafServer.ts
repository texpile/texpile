// one doc served the way Overleaf's real-time and document updater serve it, over sockets with random delays
import { applyOtOp, type OtOp } from '$lib/overleaf/ot/otOp';
import { transformOtOp } from '$lib/overleaf/ot/otTransform';
import type { OverleafSocket, OverleafUpdate } from '$lib/overleaf/ot/overleafSocket';

type Handler = (...args: unknown[]) => void;
type Logged = { doc: string; op: OtOp; v: number; meta: { source: string } };

const MAX_AGE_OF_OP = 80;

function asLatin1(text: string): string {
	return String.fromCharCode(...new TextEncoder().encode(text));
}

const UPDATE_KEYS = new Set(['doc', 'op', 'v', 'dupIfSource', 'meta', 'lastV', 'hash']);

function validUpdate(update: OverleafUpdate): boolean {
	if (!Object.keys(update).every((key) => UPDATE_KEYS.has(key))) return false;
	if (!Array.isArray(update.op) || update.op.length === 0) return false;
	return update.op.every((c) => Number.isInteger(c.p) && c.p >= 0 && Object.keys(c).length === 2);
}

export class FakeSocket implements OverleafSocket {
	alive = true;
	private handlers = new Map<string, Set<Handler>>();
	private upAt = 0;
	private downAt = 0;
	private uplink = new Set<ReturnType<typeof setTimeout>>();
	private acks = new Set<(error: Error) => void>();

	constructor(
		readonly publicId: string,
		private readonly server: FakeOverleafServer
	) {}

	emit(name: string, args: unknown[]): Promise<unknown[]> {
		if (!this.alive) return Promise.reject(new Error('closed'));
		return new Promise((resolve, reject) => {
			const fail = (error: Error) => reject(error);
			this.acks.add(fail);
			const at = (this.upAt = Math.max(this.upAt, Date.now() + this.server.delay()));
			const timer = setTimeout(() => {
				this.uplink.delete(timer);
				this.server.handle(this, name, args, (error, reply) => {
					this.down(() => {
						this.acks.delete(fail);
						if (error) reject(new Error(error));
						else resolve(reply ?? []);
					});
				});
			}, at - Date.now());
			this.uplink.add(timer);
		});
	}

	on(name: string, handler: Handler): () => void {
		let set = this.handlers.get(name);
		if (!set) this.handlers.set(name, (set = new Set()));
		set.add(handler);
		return () => set.delete(handler);
	}

	send(name: string, ...args: unknown[]): void {
		this.down(() => this.dispatch(name, args));
	}

	/** the server's last words before it drops the connection, delivered together */
	sendLast(...events: [string, ...unknown[]][]): void {
		this.down(() => {
			for (const [name, ...args] of events) this.dispatch(name, args);
			this.kill();
		});
	}

	/** the connection drops; with `loseUplink` what it sent and the server has not read yet is lost */
	kill(loseUplink = false): void {
		if (!this.alive) return;
		this.alive = false;
		this.server.forget(this);
		if (loseUplink) for (const timer of this.uplink) clearTimeout(timer);
		for (const fail of this.acks) fail(new Error('closed'));
		this.acks.clear();
		this.dispatch('disconnect', []);
	}

	private down(deliver: () => void): void {
		const at = (this.downAt = Math.max(this.downAt, Date.now() + this.server.delay()));
		setTimeout(() => {
			if (this.alive) deliver();
		}, at - Date.now());
	}

	private dispatch(name: string, args: unknown[]): void {
		for (const handler of [...(this.handlers.get(name) ?? [])]) handler(...args);
	}
}

export class FakeOverleafServer {
	version = 0;
	log: Logged[] = [];
	/** how many ops a catch-up can still return */
	keptOps = Infinity;
	applied = 0;
	errors: string[] = [];
	private sockets = new Set<FakeSocket>();
	private queue: { socket: FakeSocket; update: OverleafUpdate & { dupIfSource?: string[] } }[] = [];
	private holding = false;
	private nextId = 1;

	constructor(
		readonly docId: string,
		public text: string,
		private readonly random: () => number = Math.random,
		private readonly maxDelay = 20
	) {}

	delay(): number {
		return Math.floor(this.random() * this.maxDelay);
	}

	connect(): FakeSocket {
		const socket = new FakeSocket(`P.${this.nextId++}`, this);
		this.sockets.add(socket);
		return socket;
	}

	forget(socket: FakeSocket): void {
		this.sockets.delete(socket);
	}

	/** updates wait in the queue until `release` */
	hold(): void {
		this.holding = true;
	}

	release(): void {
		this.holding = false;
		for (const { socket, update } of this.queue.splice(0)) this.apply(socket, update);
	}

	get idle(): boolean {
		return this.queue.length === 0;
	}

	handle(socket: FakeSocket, name: string, args: unknown[], ack: (error?: string, reply?: unknown[]) => void): void {
		if (name === 'joinDoc') {
			const fromVersion = args[1] as number;
			if (fromVersion >= 0 && this.version - fromVersion > Math.min(this.keptOps, this.log.length)) {
				return ack('doc updater could not load requested ops');
			}
			const ops = fromVersion >= 0 ? this.log.slice(fromVersion) : [];
			return ack(undefined, [this.text.split('\n').map(asLatin1), this.version, ops, {}, 'sharejs-text-ot', {}]);
		}
		if (name === 'applyOtUpdate') {
			const update = args[1] as OverleafUpdate & { dupIfSource?: string[] };
			// the real-time service's schema; a refused update drops the sender
			if (!validUpdate(update)) {
				this.errors.push('Invalid input');
				ack('Invalid input');
				setTimeout(() => socket.kill(), this.maxDelay + 1);
				return;
			}
			ack(undefined, []);
			if (this.holding) this.queue.push({ socket, update });
			else this.apply(socket, update);
			return;
		}
		ack(undefined, []);
	}

	private apply(socket: FakeSocket, update: OverleafUpdate & { dupIfSource?: string[] }): void {
		if (update.v > this.version) return this.fail('Op at future version');
		if (update.v + MAX_AGE_OF_OP < this.version) return this.fail('Op too old');
		let op = update.op!;
		for (const old of this.log.slice(update.v)) {
			if (update.dupIfSource?.includes(old.meta.source)) {
				if (socket.alive) socket.send('otUpdateApplied', { v: old.v, doc: this.docId });
				return;
			}
			op = transformOtOp(op, old.op, 'left');
		}
		op = op.map((c) => ('i' in c ? { ...c, i: c.i.replace(/[\uD800-\uDFFF]/g, '�') } : c));
		try {
			this.text = applyOtOp(this.text, op)
				.split(/\r\n|\n|\r/)
				.join('\n');
		} catch {
			return this.fail('Delete component does not match');
		}
		const logged: Logged = { doc: this.docId, op, v: this.version, meta: { source: socket.publicId } };
		this.log.push(logged);
		this.version++;
		this.applied++;
		for (const each of this.sockets) {
			if (each === socket) each.send('otUpdateApplied', { v: logged.v, doc: this.docId });
			else each.send('otUpdateApplied', logged);
		}
	}

	/** sends an update out and then drops it, as the server does when its hash is wrong */
	phantom(op: OtOp): void {
		this.fail('Invalid hash', { doc: this.docId, op, v: this.version, meta: { source: 'P.phantom' } });
	}

	fail(message: string, sentFirst?: OverleafUpdate): void {
		this.errors.push(message);
		for (const socket of [...this.sockets]) {
			this.forget(socket);
			const error: [string, ...unknown[]] = ['otUpdateError', message, { doc_id: this.docId }];
			if (sentFirst) socket.sendLast(['otUpdateApplied', sentFirst], error);
			else socket.sendLast(error);
		}
	}
}
