// the same suggestion under another id: an undo brings back a withdrawn one, a recorder elsewhere names its own
import type { EditorState, Transaction } from 'prosemirror-state';
import { ADDED, REMOVED, suggestionOf, type BlockSuggestion } from './suggestSchema';

type PlacedEntry = { id: string; from: number; to: number; restore: string };

// the old words as they read: the editor and the log may break a line or space them differently
function wordsOf(restore: string): string {
	return restore.replace(/\s+/g, ' ').trim();
}

function byPlace(a: Pick<PlacedEntry, 'from' | 'to' | 'restore'>, b: Pick<PlacedEntry, 'from' | 'to' | 'restore'>): number {
	const x = wordsOf(a.restore);
	const y = wordsOf(b.restore);
	return a.from - b.from || a.to - b.to || (x < y ? -1 : x > y ? 1 : 0);
}

type ShapedEntry = { ids: string[]; from: number; to: number; restore: string };

function shaped(e: PlacedEntry): ShapedEntry {
	return { ids: [e.id], from: e.from, to: e.to, restore: e.restore };
}

// Overleaf keeps a replace as the letters that changed: "past" typed over as "prior" is "ast" to "rior" there
function lettersChanged(e: ShapedEntry, text: string): ShapedEntry {
	const quote = text.slice(e.from, e.to);
	let head = 0;
	while (head < quote.length && head < e.restore.length && quote[head] === e.restore[head]) head++;
	let tail = 0;
	while (
		tail < quote.length - head &&
		tail < e.restore.length - head &&
		quote[quote.length - 1 - tail] === e.restore[e.restore.length - 1 - tail]
	)
		tail++;
	return slidLeft({ ids: e.ids, from: e.from + head, to: e.to - tail, restore: e.restore.slice(head, e.restore.length - tail) }, text);
}

// words put in or taken out beside the same letters read alike at several places: " very" after "past" is "very " after the space
function slidLeft(e: ShapedEntry, text: string): ShapedEntry {
	let { from, to, restore } = e;
	while (from > 0 && !restore && to > from && text[from - 1] === text[to - 1]) {
		from--;
		to--;
	}
	while (from > 0 && from === to && restore && text[from - 1] === restore[restore.length - 1]) {
		restore = text[from - 1] + restore.slice(0, -1);
		from = to = from - 1;
	}
	return { ids: e.ids, from, to, restore };
}

// and words typed where others were taken out as one replace, as Overleaf pairs its changes
function pairedLikeOverleaf(entries: ShapedEntry[]): ShapedEntry[] {
	const paired = new Set<ShapedEntry>();
	const out: ShapedEntry[] = [];
	for (const del of entries) {
		if (del.to > del.from || !del.restore) continue;
		const ins = entries.find((e) => !paired.has(e) && !e.restore && e.to > e.from && (e.from === del.from || e.to === del.from));
		if (!ins) continue;
		paired.add(ins).add(del);
		out.push({ ids: [...del.ids, ...ins.ids], from: ins.from, to: ins.to, restore: del.restore });
	}
	return [...out, ...entries.filter((e) => !paired.has(e))];
}

function matchedIds(a: ShapedEntry[], b: ShapedEntry[]): Map<string, string> | null {
	if (a.length !== b.length) return null;
	a.sort(byPlace);
	b.sort(byPlace);
	const ids = new Map<string, string>();
	for (let i = 0; i < a.length; i++) {
		if (byPlace(a[i], b[i]) !== 0 || b[i].ids.length !== 1) return null;
		for (const id of a[i].ids) {
			const was = ids.get(id);
			if (was !== undefined && was !== b[i].ids[0]) return null;
			ids.set(id, b[i].ids[0]);
		}
	}
	return new Map([...ids].filter(([from, to]) => from !== to));
}

/** the log's id for each of the document's that differs, when both hold the same suggestions at the same places of `text` */
export function idsToAdopt(held: readonly PlacedEntry[], log: readonly PlacedEntry[], text: string): Map<string, string> | null {
	const own = held.filter((e) => e.to > e.from || e.restore).map(shaped);
	const theirs = log.map((e) => lettersChanged(shaped(e), text));
	return (
		matchedIds(
			own.map((e) => lettersChanged(e, text)),
			[...theirs]
		) ??
		matchedIds(
			pairedLikeOverleaf(own).map((e) => lettersChanged(e, text)),
			theirs
		)
	);
}

const BLOCK_KEYS = ['added', 'removed', 'joined', 'split'] as const;

export function renameSuggestions(state: EditorState, ids: ReadonlyMap<string, string>): Transaction {
	const tr = state.tr;
	state.doc.descendants((node, pos) => {
		const s = suggestionOf(node);
		if (s && BLOCK_KEYS.some((k) => s[k] && ids.has(s[k]))) {
			const next: BlockSuggestion = { ...s };
			for (const k of BLOCK_KEYS) if (s[k]) next[k] = ids.get(s[k]) ?? s[k];
			tr.setNodeAttribute(pos, 'suggest', next);
		}
		for (const m of node.marks) {
			const to = (m.type.name === ADDED || m.type.name === REMOVED) && ids.get(m.attrs.id as string);
			if (!to) continue;
			const renamed = m.type.create({ id: to });
			if (node.isText) tr.removeMark(pos, pos + node.nodeSize, m).addMark(pos, pos + node.nodeSize, renamed);
			else tr.removeNodeMark(pos, m).addNodeMark(pos, renamed);
		}
		return true;
	});
	return tr;
}
