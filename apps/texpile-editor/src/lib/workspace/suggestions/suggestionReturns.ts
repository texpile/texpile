// an undo or redo that puts the file back as it stood around a Reject, or an edit that took suggestions in
import { anchorEvent, deleteEvent, openEvent, resolveEvent, type CommentEvent, type CommentThread } from '$lib/comments/log';
import type { CommentAnchor } from '$lib/comments/anchor';
import { spotRanks } from '$lib/comments/suggest';
import type { PlacedSuggestion } from '$lib/comments/suggestCompare';
import { anchorOf, placedBehind, rejectedAgain, renamedFile, sameFileState, withoutRejected } from './suggestionStates';
import type { ExpectedReject, FileState } from './suggestionStates';

// as many edits as a writer undoes in a row, each holding the file twice
const KEPT = 20;
// as deep as the editors' own undo history
const REJECTS_KEPT = 100;

/** the file just before (`open`) and just after (`rejected`) a Reject, or a version from Local History that rejected several */
type UndoableReject = { file: string; threads: CommentThread[]; open: FileState; rejected: FileState };

/** a Reject undone or redone: its threads, which way, and the file it lands on; `land` keeps a redo's new sides */
export type RejectReturn = { threads: CommentThread[]; undone: boolean; now: FileState; land: () => void };

/** an edit that closed or withdrew suggestions: the file before and after it, and its threads as they stood */
type TakingEdit = { file: string; sides: FileState[]; threads: Map<string, CommentThread> };

export type ReturnedState = { state: FileState; events: CommentEvent[] };

function sameAnchor(a: CommentAnchor, b: CommentAnchor): boolean {
	return (
		a.quote === b.quote && a.prefix === b.prefix && a.suffix === b.suffix && a.start === b.start && a.end === b.end && a.rank === b.rank
	);
}

/** the log put back to how `state` holds its open suggestions: what a Reject's own revision of the others moved */
export function restoredAnchors(state: FileState, threads: CommentThread[], by: string): CommentEvent[] {
	const at = new Date().toISOString();
	const live = new Map(threads.map((t) => [t.id, t]));
	const ranks = spotRanks(state.placed);
	return state.placed.flatMap((s) => {
		const t = live.get(s.id);
		const anchor = anchorOf(state.text, s, ranks);
		if (!t || (sameAnchor(t.anchor, anchor) && t.restore === s.restore)) return [];
		return [anchorEvent({ thread: s.id, anchor, restore: s.restore, by, at })];
	});
}

export class SuggestionReturns {
	private edits: TakingEdit[] = [];
	private rejects: UndoableReject[] = [];
	private expected: ExpectedReject[] = [];

	/** someone else rejected `s`; the words it puts back arrive as their edit, which is that Reject and not a new change */
	expectReject(file: string, state: FileState, s: PlacedSuggestion): void {
		this.expected = [...this.expected.slice(1 - REJECTS_KEPT), { file, s, text: state.text, behind: placedBehind(state, s) }];
	}

	/** the file once a Reject made elsewhere has landed, if `after` is that */
	rejectedElsewhere(file: string, state: FileState, after: string): FileState | null {
		const r = this.expected.find((x) => x.file === file && x.text === state.text && withoutRejected(state, x.s).text === after);
		if (!r) return null;
		this.expected = this.expected.filter((x) => x !== r);
		// not from `state`: the refit on the resolve event has already dropped `r.s` from it
		return withoutRejected(state, r.s, r.behind);
	}

	noteReject(file: string, threads: CommentThread[], open: FileState, rejected: FileState): void {
		this.rejects = [...this.rejects.slice(1 - REJECTS_KEPT), { file, threads, open, rejected }];
	}

	// an undo of a Reject lands exactly on the file as it was before it, and brings the same threads back
	// rather than making the words a new change; a redo lands on the file after it and rejects it again
	rejectBack(file: string, state: FileState, after: string): RejectReturn | null {
		const mine = this.rejects.filter((r) => r.file === file);
		const undo = mine.findLast((r) => after === r.open.text && sameFileState(state, r.rejected));
		// by the thread a redo rejects, not by the whole file: typing undone and redone around it gets new ids
		const r = undo ?? mine.findLast((r) => r.threads.length === 1 && rejectedAgain(state, r.threads[0].id, after));
		if (!r) return null;
		if (r === undo) return { threads: r.threads, undone: true, now: r.open, land: () => {} };
		const now = rejectedAgain(state, r.threads[0].id, after)!;
		return { threads: r.threads, undone: false, now, land: () => Object.assign(r, { open: state, rejected: now }) };
	}

	note(file: string, before: FileState, after: FileState, threads: CommentThread[]): void {
		const ids = new Set([...before.placed, ...after.placed].map((s) => s.id));
		const kept = new Map(threads.filter((t) => ids.has(t.id)).map((t) => [t.id, t]));
		this.edits = [...this.edits.slice(1 - KEPT), { file, sides: [before, after], threads: kept }];
	}

	moved(from: string, to: string): void {
		for (const e of [...this.edits, ...this.rejects, ...this.expected]) e.file = renamedFile(e.file, from, to);
	}

	clear(): void {
		this.edits = [];
		this.rejects = [];
		this.expected = [];
	}

	/** `after` is the file as it stood on one side of a noted edit: its suggestions as they were there, and the events
	 *  that put the log back. A thread withdrawn since comes back under a new id, since the log never reopens a delete */
	back(file: string, now: FileState, after: string, threads: CommentThread[], by: string): ReturnedState | null {
		// straight from one side to the other: the same words typed again later are a new change
		const edit = this.edits.findLast(
			(e) => e.file === file && e.sides.some((s) => s.text === after) && e.sides.some((s) => s.text === now.text && s.text !== after)
		);
		if (!edit) return null;
		const target = edit.sides.find((s) => s.text === after)!;
		const at = new Date().toISOString();
		const live = new Map(threads.map((t) => [t.id, t]));
		const ranks = spotRanks(target.placed);
		const events: CommentEvent[] = [];
		const renamed = new Map<string, string>();
		const placed = target.placed.flatMap((s) => {
			const t = live.get(s.id);
			if (t?.decision === 'accepted' || t?.decision === 'rejected') return [];
			const anchor = anchorOf(after, s, ranks);
			if (!t) {
				const id = crypto.randomUUID();
				renamed.set(s.id, id);
				const body = edit.threads.get(s.id)?.messages[0]?.body ?? '';
				events.push(openEvent({ id, file, by: s.author, body, anchor, at, restore: s.restore }));
				return [{ ...s, id }];
			}
			if (!sameAnchor(t.anchor, anchor) || t.restore !== s.restore)
				events.push(anchorEvent({ thread: s.id, anchor, restore: s.restore, by, at }));
			if (t.resolved) events.push(resolveEvent({ thread: s.id, resolved: false, by, at }));
			return [s];
		});
		for (const s of now.placed) {
			const t = live.get(s.id);
			if (!t || placed.some((x) => x.id === s.id)) continue;
			// someone answered it: closed, so the answer stays readable
			events.push(
				t.messages.length > 1
					? resolveEvent({ thread: s.id, resolved: true, decision: 'closed', by, at })
					: deleteEvent({ thread: s.id, by, at })
			);
		}
		if (renamed.size)
			for (const e of this.edits)
				if (e.file === file)
					e.sides = e.sides.map((side) => ({ ...side, placed: side.placed.map((s) => ({ ...s, id: renamed.get(s.id) ?? s.id })) }));
		const state = { text: after, placed };
		edit.sides = edit.sides.map((side) => (side === target ? state : side));
		return { state, events };
	}
}
