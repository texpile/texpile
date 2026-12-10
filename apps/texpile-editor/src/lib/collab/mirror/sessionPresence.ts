import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import type { TextBridge } from './textBridge';

const ORIGIN = 'session-presence';

type PeerState = { user?: unknown; cursor?: { anchor?: unknown; head?: unknown } | null };

/** where the session's people stand in the folder's texts, and where the folder's own caret stands in the session's */
export class SessionPresence {
	private readonly stands = new Map<number, Awareness>();
	private destroyed = false;
	private placing = false;

	constructor(
		private readonly folder: { doc: Y.Doc; awareness: Awareness },
		private readonly session: { doc: Y.Doc; awareness: Awareness },
		private readonly bridges: () => Iterable<TextBridge>
	) {
		folder.awareness.on('change', this.sendOwn);
		session.awareness.on('change', this.placeSoon);
		this.placePeers();
		this.sendOwn();
	}

	/** a text was bound or let go: carets waiting for it can be drawn */
	bridgesChanged(): void {
		this.placePeers();
		this.sendOwn();
	}

	destroy(): void {
		if (this.destroyed) return;
		this.destroyed = true;
		this.folder.awareness.off('change', this.sendOwn);
		this.session.awareness.off('change', this.placeSoon);
		for (const id of [...this.stands.keys()]) this.drop(id);
	}

	private bridgeOf(side: 'local' | 'remote', text: unknown): TextBridge | null {
		for (const bridge of this.bridges()) if (bridge[side] === text) return bridge;
		return null;
	}

	// a position in one doc's text as the same place in the other doc's
	private translate(raw: unknown, from: { doc: Y.Doc; side: 'local' | 'remote' }): unknown {
		if (!raw) return null;
		try {
			const at = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(raw as object), from.doc);
			if (!at || !(at.type instanceof Y.Text)) return null;
			const bridge = this.bridgeOf(from.side, at.type);
			if (!bridge) return null;
			const to = from.side === 'local' ? bridge.remote : bridge.local;
			return Y.createRelativePositionFromTypeIndex(to, Math.min(at.index, to.length));
		} catch {
			// a malformed cursor is another peer's problem
			return null;
		}
	}

	private readonly sendOwn = (): void => {
		if (this.destroyed) return;
		const state = this.folder.awareness.getLocalState() as PeerState | null;
		const cursor = state?.cursor;
		const next = cursor
			? {
					anchor: this.translate(cursor.anchor, { doc: this.folder.doc, side: 'local' }),
					head: this.translate(cursor.head, { doc: this.folder.doc, side: 'local' })
				}
			: null;
		const shown = next && next.anchor && next.head ? next : null;
		const was = this.session.awareness.getLocalState()?.cursor ?? null;
		if (JSON.stringify(was) !== JSON.stringify(shown)) this.session.awareness.setLocalStateField('cursor', shown);
	};

	// a caret set inside an editor's update changes the session's awareness at once; the editor takes no dispatch then
	private readonly placeSoon = (): void => {
		if (this.placing) return;
		this.placing = true;
		queueMicrotask(() => {
			this.placing = false;
			this.placePeers();
		});
	};

	private readonly placePeers = (): void => {
		if (this.destroyed) return;
		const seen = new Set<number>();
		for (const [id, raw] of this.session.awareness.getStates()) {
			const state = raw as PeerState;
			if (id === this.session.awareness.clientID || id === this.folder.awareness.clientID || !state.user) continue;
			seen.add(id);
			const cursor = state.cursor
				? {
						anchor: this.translate(state.cursor.anchor, { doc: this.session.doc, side: 'remote' }),
						head: this.translate(state.cursor.head, { doc: this.session.doc, side: 'remote' })
					}
				: null;
			const next = { user: state.user, cursor: cursor && cursor.anchor && cursor.head ? cursor : null };
			const stand = this.stands.get(id) ?? this.standFor(id);
			if (JSON.stringify(stand.getLocalState()) !== JSON.stringify(next)) stand.setLocalState(next);
		}
		for (const id of [...this.stands.keys()]) if (!seen.has(id)) this.drop(id);
	};

	// the peer's own clientID, so the editors tell its carets apart as in a session
	private standFor(id: number): Awareness {
		const stand = new Y.Doc();
		stand.clientID = id;
		const awareness = new Awareness(stand);
		awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
			applyAwarenessUpdate(this.folder.awareness, encodeAwarenessUpdate(awareness, added.concat(updated, removed)), ORIGIN);
		});
		this.stands.set(id, awareness);
		return awareness;
	}

	private drop(id: number): void {
		const stand = this.stands.get(id);
		if (!stand) return;
		this.stands.delete(id);
		removeAwarenessStates(this.folder.awareness, [id], ORIGIN);
		stand.destroy();
	}
}
