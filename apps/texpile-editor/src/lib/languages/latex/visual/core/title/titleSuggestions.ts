import type { SuggestionMark } from '$lib/comments/activeSuggestions.svelte';

export type TitleFieldSuggestions = { ids: string[]; old: string | null; added: boolean };

/** the suggestions inside one preamble field at `from`, and its command as it was before them */
export function titleFieldSuggestions(marks: readonly SuggestionMark[], command: string, from: number): TitleFieldSuggestions | null {
	const to = from + command.length;
	const inside = marks
		.filter((s) => s.from >= from && s.to <= to && command.slice(s.from - from, s.to - from) === s.anchor.quote)
		.sort((a, b) => b.from - a.from);
	if (!inside.length) return null;
	let old = command;
	for (const s of inside) old = old.slice(0, s.from - from) + s.restore + old.slice(s.to - from);
	return { ids: inside.map((s) => s.id), old: inside.some((s) => s.restore) ? old : null, added: inside.some((s) => s.to > s.from) };
}
