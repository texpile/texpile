import { latexTreeOf } from '$lib/languages/latex/syntax/latexTrees';
import { sourceUnitsIn } from '$lib/languages/latex/parser/tree/walk/sourceUnits';
import { bodyOf } from '$lib/languages/latex/parser/tree/walk/stretch';
import { signatureIn, titleReadingIn } from '$lib/languages/latex/titleParts';
import { documentTable } from './documentTable.svelte';

/** at the end of a title command's words */
export function titleCaret(source: string): number | undefined {
	const table = documentTable.current;
	const [unit] = sourceUnitsIn(source, bodyOf(latexTreeOf(source).topNode), (name) => signatureIn(table, name));
	const body = unit?.call ? titleReadingIn(unit.call, table)?.text.body : null;
	return body ? body.from + source.slice(body.from, body.to).trimEnd().length : undefined;
}
