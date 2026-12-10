// the same suggestion under another id: an undo brings back a withdrawn one, a recorder elsewhere names its own
import type { EditorState, Transaction } from 'prosemirror-state';
import { ADDED, REMOVED, suggestionOf, type BlockSuggestion } from './suggestSchema';

type PlacedEntry = { id: string; from: number; to: number; restore: string };

// the old words as they read: the editor and the log may break a line or space them differently
function wordsOf(restore: string): string {
	return restore.replace(/\s+/g, ' ').trim();
}

function byPlace(a: PlacedEntry, b: PlacedEntry): number {
	const x = wordsOf(a.restore);
	const y = wordsOf(b.restore);
	return a.from - b.from || a.to - b.to || (x < y ? -1 : x > y ? 1 : 0);
}

/** the log's id for each of the document's that differs, when both hold the same suggestions at the same places */
export function idsToAdopt(held: readonly PlacedEntry[], log: readonly PlacedEntry[]): Map<string, string> | null {
	const a = held.filter((e) => e.to > e.from || e.restore).sort(byPlace);
	const b = [...log].sort(byPlace);
	if (a.length !== b.length) return null;
	const ids = new Map<string, string>();
	for (let i = 0; i < a.length; i++) {
		if (byPlace(a[i], b[i]) !== 0) return null;
		const was = ids.get(a[i].id);
		if (was !== undefined && was !== b[i].id) return null;
		ids.set(a[i].id, b[i].id);
	}
	return new Map([...ids].filter(([from, to]) => from !== to));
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
