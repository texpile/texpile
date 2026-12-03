import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { colorFor } from '$lib/components/initialColor';
import { offsetOfRowColumn, rowColumnOfOffset, type RowColumn } from './overleafPositions';
import type { OverleafSocket } from '../ot/overleafSocket';

export type PresenceDocs = {
	textOf(docId: string): Y.Text | null;
	docIdOf(text: Y.Text): string | null;
};

/** whose caret goes to Overleaf: the session guest's, or this window's own in a mirror folder */
export type PresenceCaret = 'guest' | 'own';

type OverleafClient = {
	id: string;
	userId: string;
	name: string;
	at: ({ docId: string } & RowColumn) | null;
};

type RemoteUser = { client: OverleafClient; awareness: Awareness };

const SEND_EVERY_MS = 250;
const ORIGIN = 'overleaf-presence';

function hashOf(text: string): number {
	let hash = 2166136261;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
	return hash >>> 0;
}

function nameOf(raw: { name?: unknown; email?: unknown }): string {
	for (const candidate of [raw.name, raw.email]) if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
	return 'Overleaf user';
}

// Overleaf's collaborators as awareness peers of the session, and the guest's caret as an Overleaf cursor
export class OverleafPresence {
	private readonly remote = new Map<string, RemoteUser>();
	private socket: OverleafSocket | null = null;
	private ownId = '';
	private offSocket: (() => void)[] = [];
	private sendTimer: ReturnType<typeof setTimeout> | null = null;
	private lastSent: { docId: string; row: number; column: number } | null = null;
	private destroyed = false;
	private created = 0;
	private readonly shown = new WeakMap<Awareness, string>();

	constructor(
		private readonly doc: Y.Doc,
		private readonly awareness: Awareness,
		private readonly docs: PresenceDocs,
		private readonly caret: PresenceCaret = 'guest'
	) {
		awareness.on('change', this.onAwarenessChange);
		doc.on('update', this.scheduleSend);
	}

	/** a new connection starts with nobody; the server lists who is there */
	setSocket(socket: OverleafSocket, ownId: string): void {
		for (const off of this.offSocket) off();
		for (const id of [...this.remote.keys()]) this.drop(id);
		this.socket = socket;
		this.ownId = ownId;
		this.offSocket = [
			socket.on('clientTracking.clientUpdated', (raw) => this.onClientUpdated(raw)),
			socket.on('clientTracking.clientDisconnected', (id) => typeof id === 'string' && this.drop(id)),
			socket.on('clientTracking.refresh', () => this.send(true))
		];
		this.lastSent = null;
		void this.loadConnected(socket);
		this.scheduleSend();
	}

	/** a doc's text arrived or changed its path: carets waiting for it can be placed */
	docsChanged(): void {
		for (const user of this.remote.values()) this.place(user);
	}

	destroy(): void {
		this.destroyed = true;
		for (const off of this.offSocket) off();
		for (const id of [...this.remote.keys()]) this.drop(id);
		if (this.sendTimer) clearTimeout(this.sendTimer);
		this.awareness.off('change', this.onAwarenessChange);
		this.doc.off('update', this.scheduleSend);
	}

	private async loadConnected(socket: OverleafSocket): Promise<void> {
		try {
			const [users] = await socket.emit('clientTracking.getConnectedUsers', []);
			if (this.destroyed || this.socket !== socket || !Array.isArray(users)) return;
			for (const raw of users as Record<string, unknown>[]) {
				const cursor = raw.cursorData as Record<string, unknown> | undefined;
				const first = typeof raw.first_name === 'string' ? raw.first_name : '';
				const last = typeof raw.last_name === 'string' ? raw.last_name : '';
				this.onClientUpdated({ ...cursor, id: raw.client_id, user_id: raw.user_id, email: raw.email, name: `${first} ${last}`.trim() });
			}
		} catch {
			// the list is a head start; every later move arrives as an event
		}
	}

	private onClientUpdated(raw: unknown): void {
		const event = raw as Record<string, unknown> | null;
		if (!event || typeof event.id !== 'string' || event.id === this.ownId) return;
		const userId = typeof event.user_id === 'string' ? event.user_id : event.id;
		const docId = event.doc_id;
		const at =
			typeof docId === 'string' && typeof event.row === 'number' && typeof event.column === 'number'
				? { docId, row: event.row, column: event.column }
				: null;
		const client: OverleafClient = { id: event.id, userId, name: nameOf(event), at };
		let user = this.remote.get(client.id);
		if (!user) {
			user = { client, awareness: this.createAwareness(client) };
			this.remote.set(client.id, user);
		} else user.client = client;
		this.place(user);
	}

	// its own clientID, never one a real peer holds, and new for each appearance because awareness clocks only count up
	private createAwareness(client: OverleafClient): Awareness {
		const taken = new Set([...this.awareness.getStates().keys(), ...[...this.remote.values()].map((u) => u.awareness.clientID)]);
		let id = hashOf(`${client.id}#${this.created++}`) || 1;
		while (taken.has(id)) id = (id + 1) >>> 0 || 1;
		const stand = new Y.Doc();
		stand.clientID = id;
		const awareness = new Awareness(stand);
		awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
			const changed = added.concat(updated, removed);
			applyAwarenessUpdate(this.awareness, encodeAwarenessUpdate(awareness, changed), ORIGIN);
		});
		return awareness;
	}

	private place(user: RemoteUser): void {
		const { client, awareness } = user;
		const text = client.at ? this.docs.textOf(client.at.docId) : null;
		let cursor: { anchor: unknown; head: unknown } | null = null;
		if (client.at && text) {
			const index = offsetOfRowColumn(text.toString(), client.at.row, client.at.column);
			const position = Y.createRelativePositionFromTypeIndex(text, index);
			cursor = { anchor: position, head: position };
		}
		const state = { user: { name: client.name, color: colorFor(client.userId) }, cursor };
		const shown = JSON.stringify(state);
		if (shown === this.shown.get(awareness)) return;
		this.shown.set(awareness, shown);
		awareness.setLocalState(state);
	}

	private drop(id: string): void {
		const user = this.remote.get(id);
		if (!user) return;
		this.remote.delete(id);
		user.awareness.destroy();
	}

	private onAwarenessChange = (): void => {
		this.scheduleSend();
	};

	private scheduleSend = (): void => {
		if (this.destroyed || this.sendTimer || !this.socket) return;
		this.sendTimer = setTimeout(() => {
			this.sendTimer = null;
			this.send(false);
		}, SEND_EVERY_MS);
	};

	// the guest is the one session peer that is neither the host nor one of Overleaf's users
	private caretToSend(): { docId: string; row: number; column: number } | null {
		if (this.caret === 'own') return this.placeOf(this.awareness.getLocalState());
		const mine = new Set([this.awareness.clientID, ...[...this.remote.values()].map((u) => u.awareness.clientID)]);
		for (const [clientId, state] of this.awareness.getStates()) {
			const at = mine.has(clientId) ? null : this.placeOf(state);
			if (at) return at;
		}
		return null;
	}

	private placeOf(state: unknown): { docId: string; row: number; column: number } | null {
		const head = (state as { cursor?: { head?: unknown } } | null)?.cursor?.head;
		if (!head) return null;
		try {
			const at = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(head as object), this.doc);
			const docId = at && at.type instanceof Y.Text ? this.docs.docIdOf(at.type) : null;
			return at && docId ? { docId, ...rowColumnOfOffset((at.type as Y.Text).toString(), at.index) } : null;
		} catch {
			// a malformed cursor is another peer's problem
			return null;
		}
	}

	private send(force: boolean): void {
		const socket = this.socket;
		if (!socket || this.destroyed) return;
		const caret = this.caretToSend();
		if (!caret) return;
		const last = this.lastSent;
		if (!force && last && last.docId === caret.docId && last.row === caret.row && last.column === caret.column) return;
		this.lastSent = caret;
		void socket.emit('clientTracking.updatePosition', [{ row: caret.row, column: caret.column, doc_id: caret.docId }]).catch(() => {});
	}
}
