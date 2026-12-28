// The things in the source that print as one: formulas, drawings, tables and pictures
import type { SyntaxNode, Tree } from '@lezer/common';
import { callAt, rolesOf } from '$lib/languages/latex/knowledge/calls/commandCalls';
import { commonEnvFacts, hasMathBody } from '$lib/languages/latex/knowledge/environments/envFacts';
import { environmentName } from '$lib/languages/latex/syntax/treeMode';
import type { Range } from '../match/places';
import { drawingNamed } from './drawingInput';

const DISPLAY = new Set(['DisplayMath', 'BracketMath', 'OwnMath']);

/** a picture file's turn among those of its float, in the order they print */
export type PictureTurn = { nth: number; of: number };
/** `picture`: null for a drawing or a table */
export type SourceObject = { range: Range; picture: PictureTurn | null };

export function nameOf(text: string, node: SyntaxNode): string {
	return node.name === 'Environment' && node.firstChild ? environmentName(text, node.firstChild) : '';
}

export function isFormula(text: string, node: SyntaxNode): boolean {
	return DISPLAY.has(node.name) || (node.name === 'Environment' && hasMathBody(commonEnvFacts(nameOf(text, node))));
}

export function isDrawing(text: string, node: SyntaxNode): boolean {
	return node.name === 'Environment' && commonEnvFacts(nameOf(text, node)).body === 'code';
}

export function isTable(text: string, node: SyntaxNode): boolean {
	return node.name === 'Environment' && !!commonEnvFacts(nameOf(text, node)).cells && !isFormula(text, node);
}

function pictureAt(text: string, node: SyntaxNode): Range | null {
	if (node.name !== 'ControlWord') return null;
	const call = callAt(text, node.from);
	return call?.args.some((a) => rolesOf(a.arg).includes('graphic')) ? { from: node.from, to: call.end } : null;
}

function drawingInputAt(text: string, node: SyntaxNode): Range | null {
	if (node.name !== 'ControlWord' || text.slice(node.from, node.to) !== '\\input') return null;
	const end = text.indexOf('}', node.to) + 1;
	return drawingNamed(text.slice(node.from, end)) ? { from: node.from, to: end } : null;
}

/** the \includegraphics calls, drawings and tables between two offsets */
export function objectsIn(text: string, tree: Tree, from: number, to: number): Range[] {
	const out: Range[] = [];
	tree.iterate({
		from,
		to,
		enter({ node }) {
			if (node.from < from) return;
			if (isDrawing(text, node) || isTable(text, node)) {
				out.push({ from: node.from, to: node.to });
				return false;
			}
			const picture = pictureAt(text, node) ?? drawingInputAt(text, node);
			if (picture) out.push(picture);
		}
	});
	return out;
}

/** the outermost ancestor of `at` that `test` takes, itself included */
export function around(tree: Tree, at: number, test: (node: SyntaxNode) => boolean): SyntaxNode | null {
	let found: SyntaxNode | null = null;
	for (let node: SyntaxNode | null = tree.resolveInner(at, 1); node; node = node.parent) if (test(node)) found = node;
	return found;
}

function floatAt(text: string, tree: Tree, at: number): SyntaxNode | null {
	return around(tree, at, (n) => n.name === 'Environment' && nameOf(text, n) !== 'document');
}

export function inSameFloat(text: string, tree: Tree, a: number, b: number): boolean {
	const float = floatAt(text, tree, a);
	return !!float && b >= float.from && b <= float.to;
}

export function pictureTurn(text: string, tree: Tree, at: number): PictureTurn | null {
	if (!pictureAt(text, tree.resolveInner(at, 1))) return null;
	const float = floatAt(text, tree, at);
	if (!float) return { nth: 0, of: 1 };
	let nth = 0;
	let of = 0;
	tree.iterate({
		from: float.from,
		to: float.to,
		enter({ node }) {
			if (!pictureAt(text, node)) return;
			if (node.from < at) nth++;
			of++;
		}
	});
	return { nth, of };
}
