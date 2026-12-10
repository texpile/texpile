// each suggestion's words as the document holds them now, for its card while the log catches up
import type { Node as PMNode } from 'prosemirror-model';
import { ADDED, REMOVED, suggestionOf } from './suggestSchema';

/** `plain` when every piece is text: a chip's words on its card come from its source in the log */
export type LiveWords = { added: string; removed: string; plain: boolean };

const perBlock = new WeakMap<PMNode, Map<string, LiveWords>>();

function wordsFor(out: Map<string, LiveWords>, id: string): LiveWords {
	let w = out.get(id);
	if (!w) out.set(id, (w = { added: '', removed: '', plain: true }));
	return w;
}

function blockWords(block: PMNode): Map<string, LiveWords> {
	const known = perBlock.get(block);
	if (known) return known;
	const out = new Map<string, LiveWords>();
	block.descendants((node) => {
		const s = suggestionOf(node);
		const flag = s?.added ?? s?.removed;
		if (flag) {
			const w = wordsFor(out, flag);
			const text = node.textContent;
			if (s?.added) w.added += (w.added ? ' ' : '') + text;
			else w.removed += (w.removed ? ' ' : '') + text;
			return false;
		}
		for (const m of node.marks) {
			if (m.type.name !== ADDED && m.type.name !== REMOVED) continue;
			const w = wordsFor(out, m.attrs.id as string);
			if (!node.isText) w.plain = false;
			if (m.type.name === ADDED) w.added += node.isText ? node.text : node.textContent;
			else w.removed += node.isText ? node.text : node.textContent;
			return false;
		}
		return true;
	});
	perBlock.set(block, out);
	return out;
}

export function liveSuggestionWords(doc: PMNode): Map<string, LiveWords> {
	const out = new Map<string, LiveWords>();
	doc.forEach((block) => {
		for (const [id, w] of blockWords(block)) {
			const all = out.get(id);
			if (!all) out.set(id, { ...w });
			else {
				all.added = [all.added, w.added].filter(Boolean).join(' ');
				all.removed = [all.removed, w.removed].filter(Boolean).join(' ');
				all.plain &&= w.plain;
			}
		}
	});
	return out;
}
