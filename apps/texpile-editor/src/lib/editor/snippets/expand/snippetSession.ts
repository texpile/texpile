// the places of an expanded snippet, on codemirror's public pieces: its own snippet() cannot hold a brace in a default,
// a place in a place, a choice or a transform, and drops the snippet around the one that goes in
import {
	type ChangeSet,
	EditorSelection,
	EditorState,
	MapMode,
	Prec,
	StateEffect,
	StateField,
	type ChangeDesc,
	type Extension,
	type Text
} from '@codemirror/state';
import { Decoration, EditorView, keymap, WidgetType, type Command, type DecorationSet } from '@codemirror/view';
import { cmCommandKeys } from '$lib/keybindings/editors/cmCommandKeys';
import { applyTransform, type SnippetTransform } from './body/bodyTransform';

export class SnippetFieldRange {
	constructor(
		readonly field: number,
		readonly from: number,
		readonly to: number,
		readonly authored: boolean,
		readonly transform?: SnippetTransform
	) {}

	map(changes: ChangeDesc, fromSide: -1 | 1 = -1, toSide: -1 | 1 = 1): SnippetFieldRange {
		const from = changes.mapPos(this.from, fromSide, MapMode.TrackDel);
		const to = changes.mapPos(this.to, toSide, MapMode.TrackDel);
		// cut out with the text around it, as a place inside a place typed over
		if (from === null || to === null) {
			const at = changes.mapPos(this.from, fromSide);
			return new SnippetFieldRange(this.field, at, at, this.authored, this.transform);
		}
		return new SnippetFieldRange(this.field, from, to, this.authored, this.transform);
	}
}

class EmptyPlace extends WidgetType {
	// eslint-disable-next-line @typescript-eslint/naming-convention -- @codemirror WidgetType API method
	toDOM(): HTMLElement {
		const span = document.createElement('span');
		span.className = 'cm-snippetFieldPosition';
		return span;
	}
	override ignoreEvent(): boolean {
		return false;
	}
}
const emptyPlace = Decoration.widget({ widget: new EmptyPlace() });
const filledPlace = Decoration.mark({ class: 'cm-snippetField' });

export type TextSpan = { from: number; to: number };

class Session {
	readonly deco: DecorationSet;
	constructor(
		readonly ranges: readonly SnippetFieldRange[],
		readonly active: number,
		/** how many places the snippet went in at once, each with its own cursor */
		readonly spots: number,
		/** the text before the snippet went in */
		readonly before: Text,
		/** the snippet whose active place this one went in at: its places wait until this one is done */
		readonly outer: Session | null
	) {
		this.deco = Decoration.set(
			this.shownRanges().map((r) => (r.from === r.to ? emptyPlace : filledPlace).range(r.from, r.to)),
			true
		);
	}

	private shownRanges(): SnippetFieldRange[] {
		const waiting: SnippetFieldRange[] = [];
		for (let s = this.outer; s; s = s.outer) for (const r of s.ranges) if (r.field !== s.active) waiting.push(r);
		return [...this.ranges, ...waiting];
	}

	at(active: number, ranges = this.ranges): Session {
		return new Session(ranges, active, this.spots, this.before, this.outer);
	}

	// as vs code: the place being filled and those around it grow when typed at their edges, the others never do,
	// an empty one staying on its side of the place being filled
	map(changes: ChangeDesc): Session {
		const filling = this.ranges.filter((r) => r.field === this.active);
		return new Session(
			this.ranges.map((r, i) => {
				if (r.field === this.active || filling.some((f) => r.from <= f.from && r.to >= f.to && r.to - r.from > f.to - f.from))
					return r.map(changes);
				const side = (pos: number, otherwise: -1 | 1): -1 | 1 => {
					const k = this.ranges.findIndex((f) => f.field === this.active && (f.from === pos || f.to === pos));
					return k < 0 ? otherwise : k < i ? 1 : -1;
				};
				return r.from === r.to ? r.map(changes, side(r.from, -1), side(r.from, -1)) : r.map(changes, side(r.from, 1), side(r.to, -1));
			}),
			this.active,
			this.spots,
			this.before,
			this.outer?.map(changes) ?? null
		);
	}

	/** with text inserted in the active place, which grows over what the text replaced beside it; null for text elsewhere */
	around(inserted: readonly TextSpan[]): Session | null {
		function touches(r: SnippetFieldRange, span: TextSpan): boolean {
			return span.from <= r.to && span.to >= r.from;
		}
		if (!inserted.every((span) => this.ranges.some((r) => r.field === this.active && touches(r, span)))) return null;
		const ranges = this.ranges.map((r) => {
			const spans = r.field === this.active ? inserted.filter((span) => touches(r, span)) : [];
			const from = Math.min(r.from, ...spans.map((span) => span.from));
			const to = Math.max(r.to, ...spans.map((span) => span.to));
			return new SnippetFieldRange(r.field, from, to, r.authored, r.transform);
		});
		return this.at(this.active, ranges);
	}

	get last(): number {
		return Math.max(...this.ranges.map((r) => r.field));
	}

	holds(selection: EditorSelection): boolean {
		return selection.ranges.every((s) => this.ranges.some((r) => r.field === this.active && r.from <= s.from && r.to >= s.to));
	}

	selection(field: number): EditorSelection {
		return EditorSelection.create(this.ranges.filter((r) => r.field === field).map((r) => EditorSelection.range(r.from, r.to)));
	}
}

const setSession = StateEffect.define<Session | null>({ map: (session, changes) => session?.map(changes) ?? null });

const sessionField = StateField.define<Session | null>({
	create: () => null,
	update(current, tr) {
		for (const e of tr.effects) if (e.is(setSession)) return e.value;
		let session = current && tr.docChanged ? current.map(tr.changes) : current;
		// as vs code: an undo back to before the snippet ends it
		if (tr.docChanged) for (let s = session; s; s = s.outer) if (tr.newDoc.eq(s.before)) session = s.outer;
		// moving out of the place ends it, as in codemirror's own snippets
		while (session && tr.selection && !session.holds(tr.selection)) session = session.outer;
		return session;
	},
	provide: (f) => EditorView.decorations.from(f, (session) => session?.deco ?? Decoration.none)
});

function cutOut(session: Session, field: number): boolean {
	return session.ranges.every((r) => r.field !== field || (r.authored && r.from === r.to));
}

type PlaceMove = { session: Session; next: number };

function placeFrom(session: Session, dir: 1 | -1): PlaceMove | null {
	let next = session.active + dir;
	while (next > 0 && next < session.last && cutOut(session, next)) next += dir;
	if (next >= 0) return { session, next };
	return session.outer && placeFrom(session.outer, dir);
}

// as vs code: leaving a place applies its transforms, and a place cut out with its text is skipped
function moveField(dir: 1 | -1): Command {
	return (view) => {
		const { state } = view;
		const current = state.field(sessionField, false);
		const move = current ? placeFrom(current, dir) : null;
		if (!move) return false;
		const { session, next } = move;
		const changes = state.changes(
			session.ranges.flatMap((r) => {
				if (r.field !== session.active || !r.transform) return [];
				const before = state.sliceDoc(r.from, r.to);
				const after = applyTransform(r.transform, before);
				return after === before ? [] : [{ from: r.from, to: r.to, insert: after }];
			})
		);
		const moved = session.map(changes);
		view.dispatch({
			changes,
			selection: moved.selection(next),
			effects: setSession.of(dir > 0 && next === session.last ? moved.outer : moved.at(next)),
			scrollIntoView: true
		});
		return true;
	};
}

export const nextSnippetPlace = moveField(1);
export const previousSnippetPlace = moveField(-1);

// as vs code: Escape leaves every snippet, with one cursor
export function endSnippets(view: EditorView): boolean {
	const { state } = view;
	if (!state.field(sessionField, false)) return false;
	view.dispatch({ effects: setSession.of(null), selection: EditorSelection.create([state.selection.main]) });
	return true;
}

// moving out of a place used twice drops the cursor the snippet put in the copy; vs code keeps it until Escape,
// texstudio and overleaf never show one
const dropCopyCursors = EditorState.transactionFilter.of((tr) => {
	const session = tr.startState.field(sessionField, false);
	if (!session || session.spots !== 1 || !tr.selection || tr.effects.some((e) => e.is(setSession))) return tr;
	const count = tr.selection.ranges.length;
	if (count < 2 || count !== tr.startState.selection.ranges.length || !session.holds(tr.startState.selection)) return tr;
	if ((tr.docChanged ? session.map(tr.changes) : session).holds(tr.selection)) return tr;
	return [tr, { selection: EditorSelection.create([tr.selection.main]), sequential: true }];
});

// a click into another place goes there, as in codemirror's own snippets
const clickIntoPlace = EditorView.domEventHandlers({
	mousedown(event, view) {
		const current = view.state.field(sessionField, false);
		const pos = current ? view.posAtCoords({ x: event.clientX, y: event.clientY }) : null;
		if (!current || pos === null) return false;
		let session: Session | null = current;
		let hit: SnippetFieldRange | undefined;
		while (session && !(hit = session.ranges.find((r) => r.from <= pos && r.to >= pos))) session = session.outer;
		if (!session || !hit || hit.field === session.active) return false;
		view.dispatch({
			selection: session.selection(hit.field),
			effects: setSession.of(hit.field < session.last ? session.at(hit.field) : session.outer),
			scrollIntoView: true
		});
		return true;
	}
});

const placeTheme = EditorView.baseTheme({
	'&light .cm-snippetField': { backgroundColor: '#00000022' },
	'&dark .cm-snippetField': { backgroundColor: '#ffffff22' },
	'.cm-snippetFieldPosition': {
		verticalAlign: 'text-top',
		width: 0,
		height: '1.15em',
		display: 'inline-block',
		margin: '0 -0.7px -.7em',
		borderLeft: '1.4px dotted var(--faint-text)'
	}
});

export const snippetSession: Extension = [
	sessionField,
	dropCopyCursors,
	Prec.highest([
		cmCommandKeys({ 'editor.nextSnippetPlace': nextSnippetPlace, 'editor.previousSnippetPlace': previousSnippetPlace }),
		keymap.of([{ key: 'Escape', run: endSnippets }])
	]),
	clickIntoPlace,
	placeTheme
];

export type ExpandedPlaces = { ranges: SnippetFieldRange[]; spots: number; inserted: TextSpan[] };

/** a snippet going in with `changes`, inside the one whose place it is typed in; one without places only grows that place */
export function snippetSessionEffects(
	state: EditorState,
	changes: ChangeSet,
	{ ranges, spots, inserted }: ExpandedPlaces
): StateEffect<unknown>[] {
	const current = state.field(sessionField, false);
	const outer = current?.map(changes).around(inserted) ?? null;
	if (!ranges.some((r) => r.field > 0)) return current ? [setSession.of(outer)] : [];
	const effects: StateEffect<unknown>[] = [setSession.of(new Session(ranges, 0, spots, state.doc, outer))];
	if (current === undefined) effects.push(StateEffect.appendConfig.of(snippetSession));
	return effects;
}

/** a snippet's places are still being filled in */
export function inSnippet(state: EditorState): boolean {
	return !!state.field(sessionField, false);
}
