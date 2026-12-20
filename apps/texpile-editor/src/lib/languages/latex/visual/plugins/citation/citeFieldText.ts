// what biblatex prints for \citefield, \citelist and \citename with its default formats
import { bibDisplayText, type BiblatexReference } from '$lib/languages/latex/visual/core';
import type { CiteFieldForm } from '$lib/languages/latex/knowledge/calls/citeCommands';

export type CiteFieldCall = { keys: string; field: string; prenote: string; postnote: string };

// biblatex's default maxcitenames
const MAX_NAMES = 3;

/** A and B, A, B, and C */
function joined(items: string[]): string {
	if (items.length <= 2) return items.join(' and ');
	return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
}

/** cut at each match of `sep` outside braces: {Acme, Inc.} and {Barnes and Noble} stay whole */
function splitOutsideBraces(text: string, sep: RegExp): string[] {
	const at = new RegExp(sep.source, 'y');
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '{') depth++;
		else if (text[i] === '}') depth = Math.max(0, depth - 1);
		else if (depth === 0) {
			at.lastIndex = i;
			const match = at.exec(text);
			if (match?.[0]) {
				parts.push(text.slice(start, i));
				start = i + match[0].length;
				i = start - 1;
			}
		}
	}
	return [...parts, text.slice(start)];
}

/** Knuth, Donald E. as Donald E. Knuth */
function givenFirst(name: string): string {
	const parts = splitOutsideBraces(name, /,/).map((p) => p.trim());
	if (parts.length === 1) return parts[0];
	const [family, ...rest] = parts;
	const given = rest.at(-1) ?? '';
	const suffix = rest.length > 1 ? ` ${rest[0]}` : '';
	return `${given} ${family}${suffix}`.trim();
}

function listItems(raw: string): string[] {
	return splitOutsideBraces(raw, /\s+and\s+/)
		.map((item) => item.trim())
		.filter(Boolean);
}

function valueOf(form: CiteFieldForm, reference: BiblatexReference, field: string): string | null {
	const name = field.toLowerCase();
	let raw = reference[name];
	if (typeof raw !== 'string' && name === 'year' && reference.date) raw = reference.date.slice(0, 4);
	if (typeof raw !== 'string' || !raw.trim()) return null;
	if (form === 'field') return bibDisplayText(raw);
	const items = listItems(raw);
	const others = items.at(-1)?.toLowerCase() === 'others';
	const shown = (others ? items.slice(0, -1) : items).map((item) => bibDisplayText(form === 'names' ? givenFirst(item) : item));
	if (form === 'names' && shown.length > MAX_NAMES) return `${shown[0]} et al.`;
	return others ? `${shown.join(', ')} et al.` : joined(shown);
}

const NUMERAL = String.raw`(?:\d+|[ivxlcdm]+|[IVXLCDM]+)`;
const ONE_PAGE = new RegExp(`^${NUMERAL}$`);
const PAGES = new RegExp(String.raw`^${NUMERAL}(?:\s*(?:-+|–|,|;|/|&)\s*${NUMERAL}?)+$`);

/** biblatex's postnote format: 12 as p. 12, 12-15 as pp. 12–15 */
function pageNote(note: string): string {
	const trimmed = note.trim();
	if (ONE_PAGE.test(trimmed)) return `p.\u00a0${trimmed}`;
	if (PAGES.test(trimmed)) return `pp.\u00a0${trimmed.replace(/-+/g, '–')}`;
	return note;
}

/** a missing entry prints its key and a missing field its name, as biblatex does in bold */
export function citeFieldText(
	form: CiteFieldForm,
	call: CiteFieldCall,
	references: BiblatexReference[]
): { text: string; broken: boolean } {
	let broken = false;
	const values = call.keys
		.split(',')
		.map((key) => key.trim())
		.filter(Boolean)
		.map((key) => {
			const reference = references.find((ref) => ref.key === key);
			const value = reference ? valueOf(form, reference, call.field.trim()) : null;
			if (value === null) broken = true;
			return value ?? (reference ? call.field.trim() : key);
		});
	const body = [call.prenote, values.join('; ')].filter(Boolean).join(' ');
	return { text: [body, call.postnote && pageNote(call.postnote)].filter(Boolean).join(', '), broken };
}
