import * as Y from 'yjs';
import { resolveMergeOnto } from '$lib/diff/comparison/mergeResolve';
import { applyEdits, applyEditsToText, editsBetween } from '$lib/mirror/textEdits';
import { SEED_ORIGIN } from '../sharedFiles';

/** the origin of every change a bridge makes, which the other side's listener lets through unanswered */
export const BRIDGE_ORIGIN = 'session-bridge';

const SYNCED_DELAY_MS = 600;

export type BridgeMerge = { text: string; conflict: boolean; localText: string };

/** the one text a folder's copy and the session's copy of a file become when they start from `base` */
export function mergeBridgeTexts(base: string | undefined, local: string, remote: string): BridgeMerge {
	function take(text: string, conflict = false): BridgeMerge {
		return { text, conflict, localText: local };
	}
	if (local === remote) return take(remote);
	if (base === undefined) return take(remote, local !== '');
	if (base === remote) return take(local);
	if (base === local) return take(remote);
	const merge = resolveMergeOnto(remote, base, local);
	return merge ? take(applyEdits(local, merge)) : take(remote, true);
}

function makeEqual(text: Y.Text, to: string): void {
	const edits = editsBetween(text.toString(), to);
	if (edits.length) text.doc!.transact(() => applyEditsToText(text, edits), BRIDGE_ORIGIN);
}

/** keeps a folder's text and the session's text of one file equal, each change carried over as it happens */
export class TextBridge {
	private timer: ReturnType<typeof setTimeout> | null = null;
	private closed = false;

	constructor(
		readonly local: Y.Text,
		readonly remote: Y.Text,
		private readonly onSynced: (text: string) => void,
		private readonly readOnly: () => boolean = () => false
	) {
		local.observe(this.fromLocal);
		remote.observe(this.fromRemote);
	}

	/** both sides take the merge of what each holds since `base`; the folder's text that lost is reported back */
	join(base: string | undefined): BridgeMerge {
		const local = this.local.toString();
		const remote = this.remote.toString();
		const merge = this.readOnly() ? { text: remote, conflict: false, localText: local } : mergeBridgeTexts(base, local, remote);
		makeEqual(this.local, merge.text);
		makeEqual(this.remote, merge.text);
		this.onSynced(merge.text);
		return merge;
	}

	/** reports the text the sides agree on now, if a report is waiting */
	flush(): void {
		if (!this.timer) return;
		clearTimeout(this.timer);
		this.timer = null;
		this.report();
	}

	close(): void {
		if (this.closed) return;
		this.flush();
		this.closed = true;
		this.local.unobserve(this.fromLocal);
		this.remote.unobserve(this.fromRemote);
	}

	private readonly fromLocal = (event: Y.YTextEvent, transaction: Y.Transaction): void => {
		if (transaction.origin === BRIDGE_ORIGIN || transaction.origin === SEED_ORIGIN) return;
		if (this.readOnly()) return queueMicrotask(this.takeBack);
		this.carry(this.remote, event);
	};

	private readonly takeBack = (): void => {
		if (!this.closed) makeEqual(this.local, this.remote.toString());
	};

	private readonly fromRemote = (event: Y.YTextEvent, transaction: Y.Transaction): void => {
		if (transaction.origin === BRIDGE_ORIGIN) return;
		this.carry(this.local, event);
	};

	private carry(to: Y.Text, event: Y.YTextEvent): void {
		to.doc!.transact(() => to.applyDelta(event.delta), BRIDGE_ORIGIN);
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.timer = null;
			this.report();
		}, SYNCED_DELAY_MS);
	}

	private report(): void {
		const text = this.local.toString();
		if (text === this.remote.toString()) this.onSynced(text);
	}
}
