import { fieldsForType, type BiblatexReference } from '$lib/languages/bib/biblatex';

// what the reader adds to a reference, never a field of the entry
const BOOKKEEPING = new Set(['key', 'entrytype', 'raw', 'displayLabel', 'hasInlineComment', 'printed', 'printedAuthor']);

/** the entry's fields the form for its type has no input for */
export function extraFieldNames(reference: Partial<BiblatexReference>, shown: readonly string[]): string[] {
	return Object.entries(reference)
		.filter(([name, value]) => typeof value === 'string' && !BOOKKEEPING.has(name) && !shown.includes(name))
		.map(([name]) => name);
}

/** biblatex's fields for the type, the universal ones included, that the form does not show yet */
export function addableFieldNames(entrytype: string, taken: readonly string[]): string[] {
	return fieldsForType(entrytype.toLowerCase()).filter((name) => !taken.includes(name));
}

export function fieldNameProblem(name: string, taken: readonly string[]): 'invalid' | 'taken' | null {
	if (!/^[a-z][a-z0-9_:.-]*$/.test(name) || BOOKKEEPING.has(name)) return 'invalid';
	return taken.includes(name) ? 'taken' : null;
}
