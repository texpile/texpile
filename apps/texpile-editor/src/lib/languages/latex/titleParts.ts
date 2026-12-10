import type { Argument, TitlePart } from './knowledge/types';
import type { PackageTable } from './parser/signatures/packageTable';
import type { TreeArg, TreeCall } from './parser/tree/walk/treeArgs';
import { HEAD } from './drawnCommands';

const TITLE_PARTS: ReadonlySet<string> = new Set<TitlePart>([
	'title',
	'author',
	'affiliation',
	'email',
	'date',
	'keywords',
	'classification',
	'running',
	'mark',
	'note'
]);

export const PRINT_BLOCK = 'maketitle';
export const BLOCK_NOTE = 'thanks';

export function titlePartOf(arg: Argument | undefined): TitlePart | null {
	return arg?.part && TITLE_PARTS.has(arg.part) ? (arg.part as TitlePart) : null;
}

export function signatureIn(table: PackageTable, name: string): readonly Argument[] | undefined {
	return Object.hasOwn(table.macros, name) ? table.macros[name] : undefined;
}

export function setsTitleBlock(table: PackageTable, name: string): boolean {
	return name === PRINT_BLOCK || name === BLOCK_NOTE || !!signatureIn(table, name)?.some((arg) => titlePartOf(arg) !== null);
}

export function startsTitleBlock(source: string, table: PackageTable): boolean {
	const name = HEAD.exec(source)?.[3];
	return !!name && setsTitleBlock(table, name);
}

export type TitleReading = {
	part: TitlePart;
	text: TreeArg;
	named: string | null;
	mark: TreeArg | null;
};

export function titleReadingIn(call: TreeCall, table: PackageTable): TitleReading | null {
	const signature = signatureIn(table, call.name);
	if (!signature) return null;
	const at = signature.findIndex((arg) => titlePartOf(arg) !== null && titlePartOf(arg) !== 'mark');
	const markAt = signature.findIndex((arg, i) => i !== at && titlePartOf(arg) === 'mark');
	const textAt = at >= 0 ? at : markAt;
	const text = call.args[textAt];
	if (textAt < 0 || !text?.present || !text.body) return null;
	const mark = at >= 0 && markAt >= 0 ? call.args[markAt] : undefined;
	return {
		part: titlePartOf(signature[textAt])!,
		text,
		named: signature[textAt].placeholder ?? null,
		mark: mark?.present && mark.body ? mark : null
	};
}
