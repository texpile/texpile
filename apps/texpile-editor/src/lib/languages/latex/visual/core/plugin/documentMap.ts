import type { SyntaxNode } from '@lezer/common';
import type { Node } from 'prosemirror-model';
import type { Span, TreeImport } from '$lib/languages/latex/parser/tree/importCore/treeImport';
import type { Stretch } from '$lib/languages/latex/parser/tree/walk/stretch';
import type { ConversionContext, PmNode } from '$lib/languages/latex/parser/builders';
import type { ImportCall } from '$lib/languages/latex/parser/tree/convert/treeCalls';
import { latexDocumentPlugins } from '../../latexDocumentPlugins';
import type { LatexCommandImport, LatexDocumentPlugin, LatexEnvironmentImport, LatexMarkSave, LatexNodeSave } from './latexDocumentPlugin';

function mapOf<T>(what: string, entries: (plugin: LatexDocumentPlugin) => Readonly<Record<string, T>> | undefined): Map<string, T> {
	const map = new Map<string, T>();
	for (const plugin of latexDocumentPlugins)
		for (const [name, value] of Object.entries(entries(plugin) ?? {})) {
			if (map.has(name)) throw new Error(`two LaTeX plugins import or save the ${what} ${name}`);
			map.set(name, value);
		}
	return map;
}

export const commandImports: ReadonlyMap<string, LatexCommandImport> = mapOf('command', (p) => p.import?.commands);
export const environmentImports: ReadonlyMap<string, LatexEnvironmentImport> = mapOf('environment', (p) => p.import?.environments);
export const verbatimImports: ReadonlyMap<string, LatexEnvironmentImport> = mapOf(
	'verbatim environment',
	(p) => p.import?.verbatimEnvironments
);
export const nodeSaves: ReadonlyMap<string, LatexNodeSave> = mapOf('node', (p) => p.save?.nodes);
export const markSaves: ReadonlyMap<string, LatexMarkSave> = mapOf('mark', (p) => p.save?.marks);

type Role = 'math' | 'items';

function roleOf(role: Role): LatexEnvironmentImport | undefined {
	const claims = latexDocumentPlugins.flatMap((p) => (p.import?.roles?.[role] ? [p.import.roles[role]] : []));
	if (claims.length > 1) throw new Error(`two LaTeX plugins import the ${role} role`);
	return claims[0];
}

export const roleImports: Readonly<Record<Role, LatexEnvironmentImport | undefined>> = { math: roleOf('math'), items: roleOf('items') };

const bodies = latexDocumentPlugins.flatMap((p) => (p.import?.environmentBody ? [p.import.environmentBody] : []));

export function environmentBodyOf(name: string): NonNullable<NonNullable<LatexDocumentPlugin['import']>['environmentBody']> | undefined {
	return bodies.find((body) => body.reads(name));
}

const readers = latexDocumentPlugins.flatMap((p) => (p.import?.reads ? [p.import.reads] : []));

export function readByPlugin(name: string): boolean {
	return readers.some((reads) => reads(name));
}

const blockers = latexDocumentPlugins.flatMap((p) => (p.import?.blocks ? [p.import.blocks] : []));

export function blockByPlugin(call: ImportCall, im: TreeImport): boolean {
	return blockers.some((blocks) => blocks(call.name, im, call));
}

const boxers = latexDocumentPlugins.flatMap((p) => (p.import?.boxes ? [p.import.boxes] : []));

export function boxBlocks(im: TreeImport, outer: Span, inner: Stretch, ctx: ConversionContext): PmNode[] | null {
	for (const boxes of boxers) {
		const blocks = boxes(im, outer, inner, ctx);
		if (blocks) return blocks;
	}
	return null;
}

const groupReaders = latexDocumentPlugins.flatMap((p) => (p.import?.groups ? [p.import.groups] : []));

export function groupInlines(im: TreeImport, group: SyntaxNode, ctx: ConversionContext): PmNode[] | null {
	for (const read of groupReaders) {
		const nodes = read(im, group, ctx);
		if (nodes) return nodes;
	}
	return null;
}

const holders = latexDocumentPlugins.flatMap((p) => (p.save?.frameHolds ? [p.save.frameHolds] : []));

export function frameHolds(node: Node, parsed: Node): boolean {
	return holders.every((holds) => holds(node, parsed));
}

export const paragraphEnders: ReadonlySet<string> = new Set(latexDocumentPlugins.flatMap((p) => p.save?.endsParagraph ?? []));
