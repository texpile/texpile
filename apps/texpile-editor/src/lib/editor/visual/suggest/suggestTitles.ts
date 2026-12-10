// suggestions on the preamble's title commands, drawn on their title blocks: an edited or deleted command is its old
// block taken out and its new one put in
import type { Node as PMNode } from 'prosemirror-model';
import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';
import { isPreambleTitle, type PreambleField } from '$lib/workspace/preambleTitles';
import { holdsSuggestions } from './suggestStrip';
import { suggestionOf } from './suggestSchema';
import type { Child } from './suggestRegions';
import type { BlockReplacement, SuggestionSource } from './suggestBuild';

type Placed = { id: string; from: number; to: number };

export function inPreamble(m: SuggestionMark, source: SuggestionSource): boolean {
	// a place right where the body starts is the body's (the whole of a file without a preamble)
	return m.from < source.body.from && m.to <= source.body.from;
}

function touches(m: { from: number; to: number }, fields: readonly PreambleField[]): boolean {
	return fields.some((f) => m.from <= f.to && m.to >= f.from);
}

/** the preamble's marks a title block draws: the ones on a title command, now or in their old words */
export function titleMarks(marks: readonly SuggestionMark[], source: SuggestionSource): SuggestionMark[] {
	const fieldsOf = source.parse.titles;
	if (!fieldsOf) return [];
	const fields = fieldsOf(source.text.slice(0, source.body.from));
	return marks.filter(
		(m) =>
			inPreamble(m, source) && source.text.slice(m.from, m.to) === m.anchor.quote && (touches(m, fields) || fieldsOf(m.restore).length > 0)
	);
}

// a mark on the command, else one inside it that wrote nothing, else one beside it
function idOver(placed: readonly Placed[], f: PreambleField): string | undefined {
	return (
		placed.find((m) => m.from < f.to && m.to > f.from) ??
		placed.find((m) => m.from === m.to && m.from >= f.from && m.to <= f.to) ??
		placed.find((m) => m.from <= f.to && m.to >= f.from)
	)?.id;
}

/** the title blocks as the file and its suggestions make them; null when they stand as drawn or cannot be placed */
export function titleReplacement(
	all: readonly Child[],
	marks: readonly SuggestionMark[],
	source: SuggestionSource,
	hidden: Set<string>
): BlockReplacement | null {
	const own = marks.filter((m) => inPreamble(m, source));
	const drawable = new Set(titleMarks(own, source).map((m) => m.id));
	const at = all.flatMap((k, i) => (isPreambleTitle(k.node) ? [i] : []));
	if (!drawable.size && !at.some((i) => holdsSuggestions(all[i].node))) {
		for (const m of own) hidden.add(m.id);
		return null;
	}
	const fieldsOf = source.parse.titles;
	if (!fieldsOf) return null;
	const preamble = source.text.slice(0, source.body.from);
	let old = '';
	let pos = 0;
	const oldPlaced: Placed[] = [];
	const nowPlaced: Placed[] = [];
	for (const m of [...own].sort((a, b) => a.from - b.from || a.to - b.to)) {
		if (!drawable.has(m.id) || m.from < pos) continue;
		old += preamble.slice(pos, m.from);
		oldPlaced.push({ id: m.id, from: old.length, to: old.length + m.restore.length });
		nowPlaced.push({ id: m.id, from: m.from, to: m.to });
		old += m.restore;
		pos = m.to;
	}
	old += preamble.slice(pos);
	const nowFields = fieldsOf(preamble);
	const oldFields = fieldsOf(old);
	const written = at.map((i) => all[i].node).filter((n) => !suggestionOf(n)?.removed);
	const slots = written.map((n) => Number(n.attrs.preamble)).sort((a, b) => a - b);
	const together = !at.length || at[at.length - 1] - at[0] + 1 === at.length;
	if (!together || slots.length !== nowFields.length) {
		for (const m of own) hidden.add(m.id);
		return null;
	}
	const nowTexts = nowFields.map((f) => preamble.slice(f.from, f.to));
	const oldTexts = oldFields.map((f) => old.slice(f.from, f.to));
	let head = 0;
	while (head < oldTexts.length && head < nowTexts.length && oldTexts[head] === nowTexts[head]) head++;
	let tail = 0;
	while (
		tail < oldTexts.length - head &&
		tail < nowTexts.length - head &&
		oldTexts[oldTexts.length - 1 - tail] === nowTexts[nowTexts.length - 1 - tail]
	)
		tail++;
	const type = all[0].node.type.schema.nodes.raw_latex;
	function block(text: string, slot: number, suggest: Record<string, string> | null): PMNode {
		return type.create({ preamble: slot, suggest }, text ? type.schema.text(text) : null);
	}
	const fallback = oldPlaced[0]?.id;
	const used = new Set<string>();
	function suggested(kind: 'added' | 'removed', id: string | undefined, text: string, slot: number): PMNode[] {
		const named = id ?? fallback;
		if (!named) return [];
		used.add(named);
		return [block(text, slot, { [kind]: named })];
	}
	const removedTo = nowFields.length - tail > head ? slots[head] : head > 0 ? slots[head - 1] : (slots[head] ?? 0);
	const gone = oldFields.slice(head, oldFields.length - tail);
	const put = nowFields.slice(head, nowFields.length - tail);
	const removed = gone.map((f, i) =>
		suggested('removed', idOver(oldPlaced, f), oldTexts[head + i], gone.length === put.length ? slots[head + i] : removedTo)
	);
	const added = put.map((f, i) => suggested('added', idOver(nowPlaced, f), nowTexts[head + i], slots[head + i]));
	// commands edited one for one show each old one above its new one
	const middle = gone.length === put.length ? removed.flatMap((r, i) => [...r, ...added[i]]) : [...removed.flat(), ...added.flat()];
	const nodes = [
		...nowTexts.slice(0, head).map((t, i) => block(t, slots[i], null)),
		...middle,
		...nowTexts.slice(nowTexts.length - tail).map((t, i) => block(t, slots[nowTexts.length - tail + i], null))
	];
	for (const m of own) if (!used.has(m.id)) hidden.add(m.id);
	const current = at.map((i) => all[i].node);
	const kept = nodes.map((n, i) => (current[i] && current[i].eq(n) ? current[i] : n));
	if (kept.length === current.length && kept.every((n, i) => n === current[i])) return null;
	const from = at.length ? all[at[0]].pos : (all[0]?.pos ?? 0);
	const to = at.length ? all[at[at.length - 1]].pos + all[at[at.length - 1]].node.nodeSize : from;
	return { from, to, nodes: kept };
}
