// turning edits to the open file into suggestions, and accepting or rejecting them
import type { Node as PMNode } from 'prosemirror-model';
import { type CommentEvent, type CommentThread, type SuggestionDecision } from '$lib/comments/log';
import type { EditMode, PlacedSuggestion, TypingSide, WhitespaceChanges } from '$lib/comments/suggestCompare';
import { isOpenSuggestion } from '$lib/comments/suggest';
import type { TextSpan } from '$lib/comments/editGestures';
import { commonEnds } from '$lib/comments/suggestHunks';
import {
	activeSuggestions,
	suggestionsLog,
	takeEditedPlaces,
	takeTypedSides,
	takeVisualSuggestions,
	viewing,
	type VisualRecord
} from '$lib/comments/activeSuggestions.svelte';
import { takeHistoryStep } from '$lib/comments/decisionHistory';
import { changeEvents, decisionEvent, movedAnchorEvents } from './suggestionEvents';
import { suggestionsAfter, type ComparedChange } from './comparedChange';
import { readsAsCommitted } from '../scm/gitCommitted';
import type { AgentEdit, SourceEdit, SuggestionsDeps, UndoableAccept } from './suggestionsDeps';
import { editorCaughtUp, fileTextNow, gesturesAfter, onlySpaceBetween } from './editorText';
import { outsideEdit } from './outsideEdit';
import { PlacedRecords } from './placedRecords';
import { restoredAnchors, SuggestionReturns } from './suggestionReturns';
import { atOwnEdit, joinedOwn, placedAgain, renamedFile, restoredOver, type FileState, type RemoteEdit } from './suggestionStates';
import { sameMark, sameSuggestions, suggestionMarks, withoutRejected } from './suggestionStates';
import { noteKnownDoc } from '$lib/editor/visual/suggest/suggestRebuild';

const SPACE_WAIT_MS = 1000;
const VISUAL_IDLE_MS = 400; // the visual document is read for its suggestions when typing pauses

export class SuggestionsController {
	private states = new Map<string, FileState>();
	private placedFile: string | null = null;
	private seen: { path: string | null; file: string | null; text: string; rewraps: boolean } | null = null;
	private gestures: TextSpan[] = [];
	private sides: Record<string, TypingSide> = {};
	private chain: Promise<void> = Promise.resolve();
	private timer: ReturnType<typeof setTimeout> | null = null;
	private me: string | null = null;
	private visual: VisualRecord | null = null;
	private readonly records: PlacedRecords;
	/** the files this window changed since it last recorded where their suggestions stand */
	private editedHere = new Set<string>();
	private accepts = new Map<number, UndoableAccept>();
	private acceptSeq = 0;
	private returns = new SuggestionReturns();

	constructor(private readonly deps: SuggestionsDeps) {
		this.records = new PlacedRecords(deps);
	}

	place(file: string, text: string, atRest = false): Set<string> {
		const known = this.states.get(file);
		const reopened = !known || file !== this.placedFile;
		this.placedFile = file;
		const against = reopened ? text : known.text;
		const carried = new Map(reopened ? [] : known.placed.map((s, i) => [s.id, { ...s, i }]));
		const { kept, lost } = this.records.fit(file, against, carried, atRest);
		const same = !reopened && sameSuggestions(known.placed, kept);
		this.states.set(file, { text: against, placed: kept });
		if (!same && file === this.deps.activeFile()) this.show(against, kept);
		// warmed whether or not anything is placed yet: resolving it spawns git, and the first comparison
		// awaits it, so the words deleted while it runs are already gone from the file with nothing drawn
		// where they were
		if (this.me === null) void this.learnAuthor();
		return lost;
	}

	/** the file's suggestions where the editor placed them, when it placed them in exactly `text` */
	placedIn(file: string, text: string): PlacedSuggestion[] | null {
		const state = this.states.get(file);
		return state?.text === text ? state.placed : null;
	}

	/** a file or folder renamed in the tree; what is known of the files under it follows */
	moved(from: string, to: string): void {
		this.states = new Map([...this.states].map(([file, state]) => [renamedFile(file, from, to), state]));
		if (this.placedFile) this.placedFile = renamedFile(this.placedFile, from, to);
		if (this.seen?.file) this.seen = { ...this.seen, file: renamedFile(this.seen.file, from, to) };
		for (const decided of this.accepts.values()) decided.file = renamedFile(decided.file, from, to);
		this.returns.moved(from, to);
	}

	/** events from the recorder arrived, about these threads */
	answered(threads: Iterable<string> = []): void {
		const each = this.deps.eachRecords?.();
		if (each) for (const id of threads) this.records.changed.add(id);
		if (each || !this.deps.compares()) this.records.caughtUp = true;
	}

	clear(): void {
		this.placedFile = null;
		suggestionsLog.current = null;
		if (activeSuggestions.current.length) activeSuggestions.current = [];
	}

	textChanged(path: string | null, text: string): void {
		const visual = takeVisualSuggestions();
		this.visual = visual?.after === text ? visual : null;
		const same = this.seen && this.seen.path === path;
		const suggesting = this.deps.mode() === 'suggesting';
		const places = takeEditedPlaces();
		// words that are already compared are other people's, taken in by the editor now
		const known = this.states.get(this.deps.activeFile() ?? '')?.text === text;
		this.gestures = !same || !suggesting || known ? [] : gesturesAfter(this.gestures, places, this.seen!.text, text);
		this.sides = same ? { ...this.sides, ...takeTypedSides() } : takeTypedSides();
		this.seen = { path, file: this.deps.activeFile(), text, rewraps: this.deps.rewraps() };
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(
			() => {
				this.timer = null;
				void this.settle();
			},
			this.visual
				? VISUAL_IDLE_MS
				: suggesting && onlySpaceBetween(this.states.get(this.deps.activeFile() ?? '')?.text, text)
					? SPACE_WAIT_MS
					: 0
		);
	}

	settle(mode: EditMode = this.deps.mode()): Promise<void> {
		const file = this.deps.activeFile();
		return file ? this.run(file, fileTextNow(this.deps), mode) : this.chain;
	}

	async beforeSave(file: string, content: string): Promise<void> {
		await this.run(file, content, this.deps.mode());
		await this.beforeWrite(file, content);
	}

	/** a collaborator's change, recorded under their name and mode; the reader's own typing up to
	 *  `before` is compared first, in the reader's mode, so it stays theirs */
	remoteEdit(file: string, before: string, after: string, edit: RemoteEdit): Promise<void> {
		if (!this.states.has(file)) this.states.set(file, { text: before, placed: this.records.fit(file, before, new Map()).kept });
		const active = file === this.deps.activeFile();
		void this.run(file, before, active ? this.deps.mode() : 'editing', active ? undefined : 'paragraphs');
		const agent: AgentEdit = { by: edit.by, note: '', gestures: edit.gestures, opened: [], recordedThere: edit.recordedThere };
		return this.run(file, after, edit.mode, edit.mode === 'suggesting' ? 'exact' : 'paragraphs', agent);
	}

	/** before `content` goes to disk: what was recorded on the way goes to the log first */
	async beforeWrite(file: string, content: string): Promise<void> {
		await this.chain;
		// where each window records, the one whose edit moved the others says where they went
		if (!this.deps.eachRecords?.() || this.editedHere.delete(file)) await this.recordAnchors(file, content);
		if (this.deps.store.hasStaged) await this.deps.store.append();
		this.deps.store.saved(file);
	}

	/** typing has stopped everywhere: anchors two people's edits left behind are recorded by whoever gets here first, and
	 *  each window shows what the log says */
	async rested(file: string, content: string): Promise<void> {
		this.editedHere.add(file);
		await this.chain;
		if (this.states.get(file)?.text === content) await this.withdrawCovered(file, content);
		await this.beforeWrite(file, content);
		if (this.states.get(file)?.text === content) this.refit(file);
	}

	// two windows' records can leave one suggestion inside another, where nobody can see or answer it
	private async withdrawCovered(file: string, content: string): Promise<void> {
		this.refit(file, true);
		const changes = this.records.covered.map((id) => ({ t: 'withdraw' as const, id }));
		if (changes.length) {
			const by = await this.deps.author();
			this.deps.store.stage(...changeEvents(file, content, { placed: [], changes }, by, '', this.deps.store.threads));
		}
	}

	/** someone else rejected `id`; the words it puts back arrive as their edit, which is that Reject and not a new change */
	expectReject(id: string): void {
		for (const [file, state] of this.states) {
			const s = state.placed.find((x) => x.id === id);
			if (s) this.returns.expectReject(file, state, s);
		}
	}

	private async recordAnchors(file: string, content: string): Promise<void> {
		const state = this.states.get(file);
		if (state?.text === content && state.placed.length && this.deps.compares()) {
			const by = await this.deps.author();
			this.deps.store.stage(...movedAnchorEvents(content, state.placed, this.deps.store.forFile(file), by));
		}
	}

	/** `before` marks a write by another program (an agent, vim), which in Suggesting is the reader's suggestion unless it
	 *  leaves the file as the last commit has it: that is git's (a pull, a branch switch, a discard) */
	async adoptDisk(file: string, text: string, before?: string): Promise<void> {
		const outside = before !== undefined && this.deps.mode() === 'suggesting' && this.deps.compares();
		if (outside && !(await readsAsCommitted(this.deps.store.root, file, text)))
			await this.remoteEdit(file, before!, text, outsideEdit(before!, text, await this.deps.author()));
		else if (this.deps.store.hasStagedFor(file)) return this.discardUnsaved(file);
		else await this.run(file, text, 'editing', 'paragraphs');
		await this.beforeWrite(file, text);
	}

	/**
	 * Bringing back a version of `file` from Local History is an edit in Editing over the file as it is (`before`). The
	 * suggestions it removes are rejected rather than withdrawn, and kept as a Reject is, so the Undo on its notice,
	 * which writes `before` back, reopens the same threads, replies and all. In the log at once: the text is on disk
	 */
	async droppedBy(file: string, before: string, text: string): Promise<number> {
		await this.chain;
		return this.deps.compares() ? restoredOver(file, this.stateOn(file, before), text).dropped.size : 0;
	}

	async restoreVersion(file: string, before: string, text: string): Promise<void> {
		await this.chain;
		if (!this.deps.compares()) return;
		const open = this.stateOn(file, before);
		const r = restoredOver(file, open, text);
		const by = await this.deps.author();
		const threads = this.deps.store.threads.filter((t) => r.dropped.has(t.id));
		const rejected = await Promise.all(threads.map((t) => this.decision(t, 'rejected')));
		this.deps.store.stage(...changeEvents(file, text, r, by, '', this.deps.store.threads), ...rejected);
		const restored = { text, placed: r.placed };
		this.states.set(file, restored);
		if (threads.length) this.returns.noteReject(file, threads, open, restored);
		if (file === this.deps.activeFile()) this.show(text, r.placed);
		if (this.deps.store.hasStaged) await this.deps.store.append();
		this.deps.store.saved(file);
	}

	/** what is known of `file` when its text is `before`; for a file not open, read from the log's anchors */
	private stateOn(file: string, before: string): FileState {
		const known = this.states.get(file);
		return known?.text === before ? known : { text: before, placed: this.records.fit(file, before, new Map()).kept };
	}

	async discardUnsaved(file: string): Promise<void> {
		this.deps.store.discardStaged(file);
		this.states.delete(file);
		if (this.seen?.file === file) this.gestures = [];
		const back = this.deps.store.takeBack(file, await this.deps.author());
		if (back.length) await this.deps.commit(...back);
	}

	async finish(): Promise<void> {
		const seen = this.seen;
		if (seen?.file && this.states.has(seen.file))
			await this.run(seen.file, seen.file === this.deps.activeFile() ? fileTextNow(this.deps) : seen.text, this.deps.mode());
		if (this.deps.store.hasStaged) await this.deps.store.append();
		this.states.clear();
		this.seen = null;
		this.gestures = [];
		this.sides = {};
		this.placedFile = null;
		this.me = null;
		this.accepts.clear();
		this.returns.clear();
	}

	/** `by` names an agent deciding through MCP; the reader otherwise */
	async accept(t: CommentThread, by?: string): Promise<void> {
		if (!isOpenSuggestion(t) || this.deps.store.locked || viewing.current) return;
		await this.settle();
		const at = this.states.get(t.file)?.placed.find((s) => s.id === t.id);
		// the editor drops the old words before the thread closes, so nothing is redrawn
		if (t.file === this.deps.activeFile()) this.deps.decideInEditor?.(t.id, null);
		await this.deps.commit(...(await this.anchorNow(t.file, t.id)), await this.decision(t, 'accepted', by));
		this.drop(t.file, t.id);
		if (t.file !== this.deps.activeFile()) return;
		this.accepts.set(++this.acceptSeq, { file: t.file, thread: t, at });
		this.deps.markDecision?.(this.acceptSeq);
	}

	// the editors' undo of an Accept reopens the same thread where it stood; their redo accepts it again
	async revisitAccept(seq: number, undone: boolean): Promise<void> {
		const a = this.accepts.get(seq);
		if (!a) return;
		await this.settle();
		const again = undone ? undefined : placedAgain(this.states.get(a.file), a.thread.id, a.at);
		if (again) a.thread = this.deps.store.threads.find((t) => t.id === again.id) ?? a.thread;
		const moved = undone ? [] : await this.anchorNow(a.file, a.thread.id);
		await this.deps.commit(...moved, await this.decision(a.thread, undone ? undefined : 'accepted'));
		if (!undone) return this.drop(a.file, a.thread.id);
		if (this.states.has(a.file)) this.refit(a.file);
	}

	async reject(t: CommentThread, by?: string): Promise<boolean> {
		const file = this.deps.activeFile();
		if (!isOpenSuggestion(t) || t.file !== file || this.deps.store.locked || viewing.current) return false;
		await editorCaughtUp(this.deps);
		await this.settle();
		const text = this.deps.activeText();
		const state = this.states.get(file);
		const s = state?.text === text ? state.placed.find((x) => x.id === t.id) : undefined;
		if (!state || !s) return false;
		const decided = await this.decision(t, 'rejected', by);
		// in a session's log before the words come back, so nobody takes them for a new change
		const recorded = this.deps.commit(decided);
		const edit = { from: s.from, to: s.to, insert: s.restore };
		if (!(this.deps.decideInEditor?.(t.id, edit) || (await this.deps.applyEdit(edit)))) {
			await recorded;
			await this.deps.commit(await this.decision(t, undefined));
			return false;
		}
		const { text: next, placed: rest } = withoutRejected(state, s);
		this.states.set(file, { text: next, placed: rest });
		await recorded;
		await this.run(file, this.deps.activeText(), 'editing');
		const rejected = this.states.get(file);
		if (rejected) this.returns.noteReject(file, [t], state, rejected);
		this.show(this.states.get(file)?.text ?? next, this.states.get(file)?.placed ?? rest);
		this.deps.saveNow();
		return true;
	}

	/**
	 * An edit made for someone else, an agent: applied to the open file and recorded as a suggestion by
	 * `by` whatever mode the reader is in, with `note` as its first message. The reader's own typing is
	 * compared first so it stays theirs. Resolves the id of the suggestion it made or revised, or null when nothing was made.
	 */
	async suggestAs(by: string, edit: SourceEdit, note = ''): Promise<string | null> {
		const file = this.deps.activeFile();
		if (!file || !this.deps.compares()) return null;
		await editorCaughtUp(this.deps);
		await this.settle();
		const before = this.deps.activeText();
		if (this.states.get(file)?.text !== before) return null;
		if (!(await this.deps.applyEdit(edit))) return null;
		const after = this.deps.activeText();
		// the edit's own landing, so the change it makes is one suggestion however many words it touches
		const { start, end } = commonEnds(before, after);
		const agent: AgentEdit = { by, note, gestures: [{ from: start, to: after.length - end }], opened: [] };
		this.seen = { path: this.seen?.path ?? null, file, text: after, rewraps: this.deps.rewraps() };
		this.gestures = [];
		await this.run(file, after, 'suggesting', undefined, agent);
		return agent.opened[0] ?? null;
	}

	private run(
		file: string,
		after: string,
		mode: EditMode,
		// the rule of the editor the text was typed in, not of one switched to while the comparison waited
		whitespace: WhitespaceChanges = (this.seen?.file === file && this.seen.text === after ? this.seen.rewraps : this.deps.rewraps())
			? 'paragraphs'
			: 'exact',
		agent?: AgentEdit
	): Promise<void> {
		const active = file === this.deps.activeFile();
		if (active && this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		const measured = this.seen?.file === file && this.seen.text === after;
		const stepped = active && !agent && takeHistoryStep();
		// one undo can reach places far apart, which are not one change
		const gestures = agent ? agent.gestures : measured && !stepped ? this.gestures : [];
		const sides = active && !agent ? this.sides : {};
		const visual = measured && !agent ? (this.visual?.read() ?? null) : null;
		if (measured) this.gestures = [];
		if (active) this.sides = {};
		if (measured) this.visual = null;
		const how = { gestures, sides, whitespace, stepped, visual };
		this.chain = this.chain.then(() => this.compare(file, after, mode, how, agent)).catch(() => undefined);
		return this.chain;
	}

	private async compare(file: string, after: string, mode: EditMode, how: ComparedChange, agent?: AgentEdit): Promise<void> {
		const state = this.states.get(file);
		if (!state || state.text === after) return;
		const rejectedElsewhere = this.returns.rejectedElsewhere(file, state, after);
		if (rejectedElsewhere) return this.land(file, rejectedElsewhere, []);
		const records = this.deps.compares() && !agent?.recordedThere;
		// a guest suggesting reopens nothing: the recorder takes the returning words as a new suggestion of theirs
		if ((records || (mode === 'editing' && !agent?.recordedThere)) && (await this.revisitReject(file, state, after))) return;
		if (records && how.stepped && (await this.revisitEdit(file, state, after))) return;
		if (records) this.editedHere.add(file);
		if (mode === 'editing' && state.placed.length === 0) {
			this.states.set(file, { text: after, placed: [] });
			if (!records) this.refit(file);
			return;
		}
		const author = agent?.by ?? (await this.deps.author());
		if (!agent) this.me = author;
		const current = this.states.get(file);
		if (!current || current.text !== state.text) return;
		const all = suggestionsAfter(file, current, after, mode, author, how);
		const r = records && !agent && this.deps.eachRecords?.() ? atOwnEdit(current, after, all) : all;
		this.states.set(file, { text: after, placed: r.placed });
		// a reader who does not record draws suggested typing at once; the recorder's events replace it
		if (!records) {
			for (const c of r.changes) if (c.t === 'open') this.records.drawnHere.add(c.id);
			if (this.me && this.deps.compares())
				this.deps.store.stage(...changeEvents(file, after, joinedOwn(current, r, this.me), this.me, '', this.deps.store.threads));
			if (mode === 'editing' || this.records.changed.size) return this.refit(file);
			if (file === this.deps.activeFile()) this.show(after, r.placed);
			return;
		}
		for (const c of r.changes) this.records.changed.delete(c.id);
		for (const c of r.changes)
			if (agent && (c.t === 'open' || c.t === 'revise') && r.placed.some((s) => s.id === c.id && s.author === author))
				agent.opened.push(c.id);
		if (r.changes.some((c) => c.t === 'close' || c.t === 'withdraw'))
			this.returns.note(file, current, { text: after, placed: r.placed }, this.deps.store.threads);
		this.deps.store.stage(...changeEvents(file, after, r, author, agent?.note ?? '', this.deps.store.threads));
		if (file === this.deps.activeFile()) this.show(after, r.placed, r.drawnIn);
	}

	// an undo of an edit that took suggestions in lands on the file as it was, and brings those suggestions back
	// rather than making the words one new change; its redo takes them in again
	private async revisitEdit(file: string, state: FileState, after: string): Promise<boolean> {
		const by = await this.deps.author();
		if (this.states.get(file) !== state) return true;
		const back = this.returns.back(file, state, after, this.deps.store.threads, by);
		if (back) this.land(file, back.state, back.events);
		return !!back;
	}

	private async revisitReject(file: string, state: FileState, after: string): Promise<boolean> {
		const back = this.returns.rejectBack(file, state, after);
		if (!back) return false;
		const events = await Promise.all(back.threads.map((t) => this.decision(t, back.undone ? undefined : 'rejected')));
		const by = await this.deps.author();
		if (this.states.get(file) !== state) return true;
		back.land();
		this.land(file, back.now, [...events, ...restoredAnchors(back.now, this.deps.store.forFile(file), by)]);
		return true;
	}

	private land(file: string, state: FileState, events: CommentEvent[]): void {
		this.states.set(file, state);
		this.deps.store.stage(...events);
		if (file === this.deps.activeFile()) this.show(state.text, state.placed);
	}

	private refit(file: string, atRest = false): void {
		const state = this.states.get(file)!;
		const lost = this.place(file, state.text, atRest);
		const now = this.states.get(file)!;
		if (file === this.deps.activeFile()) this.show(now.text, now.placed);
		this.deps.onLost?.(file, lost);
	}

	// where an accepted suggestion stands as it leaves the file, so an undo of the Accept finds it there again
	private async anchorNow(file: string, id: string): Promise<CommentEvent[]> {
		const state = file === this.deps.activeFile() ? this.states.get(file) : undefined;
		if (!state) return [];
		const by = await this.deps.author();
		const moved = movedAnchorEvents(state.text, state.placed, this.deps.store.forFile(file), by);
		return moved.filter((e) => e.t === 'anchor' && e.thread === id);
	}

	private async decision(t: CommentThread, decision: SuggestionDecision | undefined, by?: string): Promise<CommentEvent> {
		return decisionEvent(t.id, decision, by ?? (await this.deps.author()));
	}

	private drop(file: string, id: string): void {
		const state = this.states.get(file);
		if (!state) return;
		const placed = state.placed.filter((s) => s.id !== id);
		this.states.set(file, { text: state.text, placed });
		if (file === this.deps.activeFile()) this.show(state.text, placed);
	}

	/** reads the reader's name again, which may now be another one */
	async learnAuthor(): Promise<void> {
		const me = await this.deps.author();
		if (me === this.me) return;
		this.me = me;
		const state = this.states.get(this.deps.activeFile() ?? '');
		if (state) this.show(state.text, state.placed);
	}

	/** `drawnIn`: the visual editor's document that made this change, which already shows it */
	private show(text: string, placed: PlacedSuggestion[], drawnIn?: PMNode): void {
		const marks = suggestionMarks(text, placed, this.me);
		if (drawnIn) noteKnownDoc(drawnIn, text, marks);
		const shown = activeSuggestions.current;
		const log = suggestionsLog.current;
		// a new text is drawn again even with the same marks, unless the editor built its document from them already
		const built = log?.text === text && sameSuggestions(log.marks, marks);
		suggestionsLog.current = { text, marks };
		if (!built || marks.length !== shown.length || marks.some((m, i) => !sameMark(m, shown[i]))) activeSuggestions.current = marks;
	}
}
