import { randomUUID } from 'node:crypto';
import type { WebContents } from 'electron';
import type { OverleafSocketEvent } from './overleafTypes';
import { OverleafSocket } from './overleafSocket';
import { readAccountPage } from './overleafPage';

// the join answer is passed through as the server sent it
type JoinProjectResponse = unknown;

type Connection = { socket: OverleafSocket; owner: WebContents };

const connections = new Map<string, Connection>();

export async function connect(owner: WebContents, projectId: string): Promise<{ connectionId: string; joined: JoinProjectResponse }> {
	const connectionId = randomUUID();
	let settle: { resolve: (v: JoinProjectResponse) => void; reject: (e: Error) => void } | null = null;
	const joined = new Promise<JoinProjectResponse>((resolve, reject) => (settle = { resolve, reject }));
	function sink(name: string, args: unknown[]) {
		if (settle && name === 'joinProjectResponse') {
			settle.resolve(args[0] as JoinProjectResponse);
			settle = null;
			return;
		}
		if (settle && (name === 'connectionRejected' || name === 'disconnect')) {
			const code = name === 'connectionRejected' ? (args[0] as { code?: string })?.code : undefined;
			settle.reject(new Error(code === 'NotAuthorized' ? 'forbidden' : name === 'connectionRejected' ? 'forbidden' : 'network'));
			settle = null;
		}
		if (name === 'disconnect') connections.delete(connectionId);
		if (!owner.isDestroyed()) {
			const event: OverleafSocketEvent = { connectionId, name, args };
			owner.send('overleaf:event', event);
		}
	}
	const socket = await OverleafSocket.open(projectId, sink);
	connections.set(connectionId, { socket, owner });
	owner.once('destroyed', () => closeConnectionsOf(owner));
	try {
		return { connectionId, joined: await joined };
	} catch (err) {
		socket.close();
		connections.delete(connectionId);
		// without a session the server turns the join away as unauthorized, the same answer as for a project the account cannot open
		if (err instanceof Error && err.message === 'forbidden' && !(await readAccountPage().catch(() => 'unknown'))) {
			throw new Error('signed-out', { cause: err });
		}
		throw err;
	}
}

function find(connectionId: string): Connection {
	const found = connections.get(connectionId);
	if (!found) throw new Error('network');
	return found;
}

export function emit(connectionId: string, name: string, args: unknown[]): Promise<unknown[]> {
	return find(connectionId).socket.emit(name, args);
}

export function disconnect(connectionId: string): void {
	connections.get(connectionId)?.socket.close();
	connections.delete(connectionId);
}

export function closeConnectionsOf(owner: WebContents): void {
	for (const [id, c] of connections) if (c.owner === owner) disconnect(id);
}

export function closeConnectionsOnServerChange(): void {
	for (const id of [...connections.keys()]) disconnect(id);
}
