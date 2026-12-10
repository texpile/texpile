import type { TreeArg, TreeCall } from '$lib/languages/latex/parser/tree/walk/treeArgs';
import { signatureIn, titleReadingIn, type TitleReading } from '$lib/languages/latex/titleParts';
import type { PackageTable } from '$lib/languages/latex/parser/signatures/packageTable';
import { documentTable } from './documentTable.svelte';

export type { TitleReading };

export function titleReading(call: TreeCall, table: PackageTable = documentTable.current): TitleReading | null {
	return titleReadingIn(call, table);
}

export function noteArgument(call: TreeCall): TreeArg | null {
	const signature = signatureIn(documentTable.current, call.name);
	const at = signature?.findIndex((arg) => arg.part === 'footnote') ?? -1;
	const arg = at >= 0 ? call.args[at] : undefined;
	return arg?.present && arg.body ? arg : null;
}
