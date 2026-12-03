import type { OverleafJoinProjectResponse, OverleafSocketEvent } from '../native/overleafTypes';
import type { OverleafSocket } from '../ot/overleafSocket';

type OverleafEventHandler = (...args: unknown[]) => void;

function bridge(): TexpileOverleafBridge {
	const native = window.texpileOverleaf;
	if (!native) throw new Error('network');
	return native;
}

// events can land before connect() resolves with the id they belong to
const early = new Map<string, OverleafSocketEvent[]>();
const live = new Map<string, OverleafConnection>();
let listening = false;

function listen(): void {
	if (listening) return;
	listening = true;
	bridge().onEvent((event) => {
		const connection = live.get(event.connectionId);
		if (connection) connection.receive(event.name, event.args);
		else if (event.name !== 'disconnect') early.set(event.connectionId, [...(early.get(event.connectionId) ?? []), event]);
	});
}

export class OverleafConnection implements OverleafSocket {
	private handlers = new Map<string, Set<OverleafEventHandler>>();
	closed = false;

	private constructor(
		readonly id: string,
		readonly joined: OverleafJoinProjectResponse
	) {}

	static async open(projectId: string): Promise<OverleafConnection> {
		listen();
		const { connectionId, joined } = await bridge().connect(projectId);
		const connection = new OverleafConnection(connectionId, joined);
		live.set(connectionId, connection);
		const missed = early.get(connectionId) ?? [];
		early.delete(connectionId);
		queueMicrotask(() => {
			for (const event of missed) connection.receive(event.name, event.args);
		});
		return connection;
	}

	get publicId(): string {
		return this.joined.publicId;
	}

	emit(name: string, args: unknown[]): Promise<unknown[]> {
		if (this.closed) return Promise.reject(new Error('network'));
		return bridge().emit(this.id, name, args);
	}

	on(name: string, handler: OverleafEventHandler): () => void {
		let set = this.handlers.get(name);
		if (!set) this.handlers.set(name, (set = new Set()));
		set.add(handler);
		return () => set.delete(handler);
	}

	receive(name: string, args: unknown[]): void {
		if (name === 'disconnect') this.drop();
		for (const handler of [...(this.handlers.get(name) ?? [])]) handler(...args);
	}

	close(): void {
		if (this.closed) return;
		this.drop();
		void bridge()
			.disconnect(this.id)
			.catch(() => {});
	}

	private drop(): void {
		this.closed = true;
		live.delete(this.id);
	}
}
