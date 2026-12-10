// the old version a suggestion log stands for, and restores read off it
import type { PlacedSuggestion } from '$lib/comments/suggestCompare';

/** the text with every suggestion rejected; null when two overlap */
export function oldVersion(text: string, placed: readonly PlacedSuggestion[]): string | null {
	let out = '';
	let at = 0;
	for (const s of [...placed].sort((x, y) => x.from - y.from || x.to - y.to)) {
		if (s.from < at || s.to > text.length) return null;
		out += text.slice(at, s.from) + s.restore;
		at = s.to;
	}
	return out + text.slice(at);
}

// where `part` sits in `old` at or after `from`, the place nearest `near` when it sits in several
function placeNear(old: string, part: string, from: number, near: number): number {
	if (!part) return Math.max(from, Math.min(near, old.length));
	let best = -1;
	for (let at = old.indexOf(part, from); at >= 0; at = old.indexOf(part, at + 1)) {
		if (best >= 0 && Math.abs(at - near) >= Math.abs(best - near)) break;
		best = at;
	}
	return best;
}

/**
 * The suggestions with each restore taken from `old` between the words around it, the editor's own restore saying
 * where; null when the words between two suggestions are not in `old` in order. Rejecting them all gives `old` exactly
 */
export function restoresFrom(old: string, text: string, placed: readonly PlacedSuggestion[]): PlacedSuggestion[] | null {
	const sorted = [...placed].sort((x, y) => x.from - y.from || x.to - y.to);
	const out: PlacedSuggestion[] = [];
	let o = 0;
	let t = 0;
	for (let i = 0; i < sorted.length; i++) {
		const s = sorted[i];
		if (s.from < t) return null;
		const before = text.slice(t, s.from);
		if (!old.startsWith(before, o)) return null;
		o += before.length;
		const next = sorted[i + 1];
		const after = text.slice(s.to, next ? next.from : text.length);
		const at = next ? placeNear(old, after, o, o + s.restore.length) : old.length - after.length;
		if (at < o) return null;
		out.push({ ...s, restore: old.slice(o, at) });
		o = at;
		t = s.to;
	}
	return old.slice(o) === text.slice(t) ? out : null;
}
