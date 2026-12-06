import type { SyntaxNode } from '@lezer/common';
import {
	TABLE_ENVS,
	environmentNameOf,
	isBlankUnit,
	type ImportCall,
	type Stretch,
	type TreeEnvironment,
	type TreeImport,
	type Unit
} from '$lib/languages/latex/visual/core/document';

export type BoxedTabular = { tabular: Unit; before: string; after: string };

function isEnvironment(u: Unit): boolean {
	return !u.call && u.piece.kind === 'node' && u.piece.node.name === 'Environment';
}

function isTabular(im: TreeImport, u: Unit): boolean {
	return isEnvironment(u) && TABLE_ENVS.includes(environmentNameOf(im, u.piece.node));
}

function boxContent(im: TreeImport, u: Unit) {
	const call = u.call;
	if (!call) {
		if (!isEnvironment(u) || environmentNameOf(im, u.piece.node) === 'center') return null;
		return im.core.environment(u.piece.node).body;
	}
	const signature = im.readings.argumentsOf(call.name) ?? [];
	if (signature.some((a) => a.part === 'caption')) return null;
	const last = call.args.filter((a) => a.present).pop();
	return last?.braced && last.body && last === call.args[call.args.length - 1] ? last.body : null;
}

export function boxedTabularOf(im: TreeImport, u: Unit): BoxedTabular | null {
	const content = boxContent(im, u);
	if (!content) return null;
	const inner = im.core.unitsIn(content).filter((x) => !isBlankUnit(x));
	if (inner.length !== 1) return null;
	const only = inner[0];
	const tabular = isTabular(im, only) ? only : boxedTabularOf(im, only)?.tabular;
	if (!tabular) return null;
	return { tabular, before: im.src.slice(u.from, tabular.from), after: im.src.slice(tabular.to, u.to) };
}

export function holdsTabularIn(im: TreeImport, s: Stretch): boolean {
	return im.core.containsTabular(s) || im.core.unitsIn(s).some((u) => boxedTabularOf(im, u) !== null);
}

// the boxes a tabular standing alone is scaled to the page with
export const TABLE_BOXES = new Set(['adjustbox', 'resizebox', 'scalebox']);

function unitOf(node: SyntaxNode, call: ImportCall | null, from: number, to: number): Unit {
	return { piece: { kind: 'node', node, from, to }, call, from, to };
}

export function boxedTabularOfCall(im: TreeImport, call: ImportCall): BoxedTabular | null {
	return TABLE_BOXES.has(call.name) ? boxedTabularOf(im, unitOf(call.node, call, call.from, call.to)) : null;
}

export function boxedTabularOfEnvironment(im: TreeImport, env: TreeEnvironment): BoxedTabular | null {
	return TABLE_BOXES.has(env.name) ? boxedTabularOf(im, unitOf(env.node, null, env.from, env.to)) : null;
}
