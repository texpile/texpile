// the shared doc as this side's visual editor last took it in. That editor takes a collaborator's
// change in only when a re-parse lands, so writing its text over the shared one erased whatever was
// still on the way; its change is made here instead and Yjs merges it with theirs
import * as Y from 'yjs';
import { resolveMergeOnto } from '$lib/diff/comparison/mergeResolve';
import { applyEditsToText, editsBetween, type MergeEdit } from '$lib/mirror/textEdits';
import { spliceDiff } from './spliceDiff';

// updates held for a copy that is not asked for; past this the older half is taken in
const HELD = 2000;

type HeldUpdate = { update: Uint8Array; touched: Set<unknown> };

export class LocalFork {
	private readonly copy = new Y.Doc();
	// the shared doc's updates since the copy's state, oldest first
	private held: HeldUpdate[] = [];
	private readonly onUpdate = (update: Uint8Array, _origin: unknown, _doc: Y.Doc, tr: Y.Transaction) => {
		this.held.push({ update, touched: new Set(tr.changed.keys()) });
		if (this.held.length > HELD) this.takeIn(this.held.length / 2);
	};

	/** `alone`: no other window makes a fork of this doc, so its letters can go right after the ones typed before them
	 *  where somebody else types at the same spot. Yjs puts the lower client id first */
	constructor(
		private readonly shared: Y.Doc,
		alone = false
	) {
		Y.applyUpdate(this.copy, Y.encodeStateAsUpdate(shared));
		if (alone) this.copy.clientID = 1;
		shared.on('update', this.onUpdate);
	}

	destroy(): void {
		this.shared.off('update', this.onUpdate);
	}

	/** carry the editor's change from `before` to `content` into `text`; with no `before` it goes in whole */
	fold(text: Y.Text, content: string, before: string | undefined, origin: unknown): void {
		const now = text.toString();
		if (content === now) return this.takeIn(this.held.length);
		// the copy can read this text off words since deleted and retyped, so a caught up editor edits the live ones
		const caughtUp = before === now;
		if (caughtUp) this.takeIn(this.held.length);
		const mine = before === undefined || caughtUp ? null : this.reading(text, before);
		if (!mine) return foldOnto(text, content, before, origin);
		const edits = editsOf(before!, content);
		if (!edits.length) return;
		let update: Uint8Array | null = null;
		function keep(u: Uint8Array) {
			update = u;
		}
		this.copy.on('update', keep);
		this.copy.transact(() => applyEditsToText(mine, edits));
		this.copy.off('update', keep);
		if (update) Y.applyUpdate(this.shared, update, origin);
	}

	// the copy's side of `text`, moved on through the held updates until it reads `before`; null when it
	// never does (the editor holds text the shared doc never had, a file reloaded from disk)
	private reading(text: Y.Text, before: string): Y.Text | null {
		const name = [...this.shared.share].find(([, t]) => (t as unknown) === text)?.[0];
		if (name === undefined) return null;
		const mine = this.copy.getText(name);
		let reads = mine.toString() === before;
		while (!reads && this.held.length) {
			const next = this.held.shift()!;
			Y.applyUpdate(this.copy, next.update);
			if (next.touched.has(text)) reads = mine.toString() === before;
		}
		return reads ? mine : null;
	}

	private takeIn(n: number): void {
		for (const next of this.held.splice(0, n)) Y.applyUpdate(this.copy, next.update);
	}
}

/** the editor's change from `before` to `content` onto the text as it is now; an editor still on an older text (a disk
 *  change it has not parsed yet) puts in only what it changed, and its whole text only where that meets the other change */
export function foldOnto(text: Y.Text, content: string, before: string | undefined, origin: unknown): void {
	const now = text.toString();
	if (before !== undefined && before !== now) {
		if (content === before) return;
		const edits = resolveMergeOnto(content, before, now);
		if (edits) {
			text.doc!.transact(() => applyEditsToText(text, edits), origin);
			return;
		}
	}
	const edits = editsOf(now, content);
	if (edits.length) text.doc!.transact(() => applyEditsToText(text, edits), origin);
}

// a keystroke can rewrite spaces elsewhere in its paragraph too, and one splice over both would take out and put back
// the words between, tearing apart what somebody else is typing there
function editsOf(before: string, content: string): MergeEdit[] {
	const whole = spliceDiff(before, content);
	if (!whole) return [];
	const { index, remove, insert } = whole;
	if (!remove || !insert) {
		const back = toWordStart(before, index, insert || before.slice(index, index + remove));
		const at = index - back;
		return [{ from: at, to: at + remove, insert: insert.slice(insert.length - back) + insert.slice(0, insert.length - back) }];
	}
	return editsBetween(before.slice(index, index + remove), insert).map((e) => ({
		from: index + e.from,
		to: index + e.to,
		insert: e.insert
	}));
}

/** how far back a word put in or taken out starts, where the splice reads "Eve " before "Ed" as "ve E" */
function toWordStart(text: string, index: number, words: string): number {
	// a letter doubled at the end of a word was typed there
	if (index === text.length || /\s/.test(text[index])) return 0;
	for (let back = 0; ; back++) {
		const at = index - back;
		if (at === 0 || /\s/.test(text[at - 1])) return back;
		if (back === words.length || text[at - 1] !== words[words.length - 1 - back]) return 0;
	}
}

export function splice(t: Y.Text, change: { index: number; remove: number; insert: string }): void {
	if (change.remove > 0) t.delete(change.index, change.remove);
	if (change.insert) t.insert(change.index, change.insert);
}
