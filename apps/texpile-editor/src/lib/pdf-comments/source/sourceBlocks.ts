// The piece of the source a comment on a whole thing stands on: a picture, a formula, a table, a paragraph
import type { SyntaxNode, Tree } from '@lezer/common';
import { callAt, rolesOf } from '$lib/languages/latex/knowledge/calls/commandCalls';
import type { Range } from '../match/places';
import { around, isDrawing, isFormula, isTable, nameOf, objectsIn } from './sourceObjects';

const INLINE = new Set(['InlineMath', 'ParenMath']);
/** what starts a unit of its own in the middle of a paragraph's source */
const UNIT_START = /^\\(?:part|chapter|section|subsection|subsubsection|item)$/;
const HEADING = /^\\(?:part|chapter|section|subsection|subsubsection)$/;

function captionAt(text: string, tree: Tree, at: number): Range | null {
	for (let node: SyntaxNode | null = tree.resolveInner(at, 1); node; node = node.parent) {
		for (let back = node.prevSibling, n = 0; back && n < 8; back = back.prevSibling, n++) {
			if (back.name !== 'ControlWord' || !/^\\caption/.test(text.slice(back.from, back.to))) continue;
			const call = callAt(text, back.from);
			if (call && call.end > at) return { from: back.from, to: call.end };
		}
	}
	return null;
}

function trimmed(text: string, from: number, to: number): Range {
	const start = from + /^\s*/.exec(text.slice(from, to))![0].length;
	return { from: start, to: start + text.slice(start, to).trimEnd().length };
}

/** the text around `at` up to a blank line, a heading, an item, a displayed formula, a float or the end of its environment */
function paragraphAt(text: string, tree: Tree, at: number): Range {
	let node = tree.resolveInner(at, 1);
	while (node.parent && node.parent.name !== 'Environment' && node.parent.name !== 'Document') node = node.parent;
	if ((node.name === 'EndEnv' || node.name === 'ParBreak') && node.prevSibling) node = node.prevSibling;
	function starts(n: SyntaxNode): boolean {
		return n.name === 'ControlWord' && UNIT_START.test(text.slice(n.from, n.to));
	}
	function parts(n: SyntaxNode | null): boolean {
		return !n || n.name === 'ParBreak' || n.name === 'BeginEnv' || n.name === 'EndEnv' || n.name === 'Environment' || isFormula(text, n);
	}
	if (node.name === 'Environment' && !isFormula(text, node)) return { from: node.from, to: node.to };
	let first = node;
	while (!starts(first) && !parts(first.prevSibling)) first = first.prevSibling!;
	let last = node;
	while (!parts(last.nextSibling) && !starts(last.nextSibling!)) last = last.nextSibling!;
	let { from } = first;
	if (starts(first) && HEADING.test(text.slice(first.from, first.to))) {
		const end = callAt(text, first.from)?.end ?? first.to;
		if (at < end) return { from: first.from, to: end };
		from = end;
	}
	// \begin{figure}[t]
	if (first.prevSibling?.name === 'BeginEnv') from += /^\s*(?:\[[^\]]*\])?/.exec(text.slice(from, last.to))![0].length;
	return trimmed(text, from, last.to);
}

function nearestTo(at: number, ranges: Range[]): Range {
	function away(r: Range): number {
		return at >= r.from && at <= r.to ? 0 : Math.min(Math.abs(r.from - at), Math.abs(r.to - at));
	}
	return ranges.reduce((best, r) => (away(r) < away(best) ? r : best));
}

/** the picture, drawing or table of the float `at` is in, or of its paragraph outside one */
function objectNear(text: string, tree: Tree, at: number): Range | null {
	let node: SyntaxNode | null = tree.resolveInner(at, 1);
	while (node && node.name !== 'Environment') node = node.parent;
	const inFloat = node && nameOf(text, node) !== 'document';
	const { from, to } = inFloat ? node! : paragraphAt(text, tree, at);
	const objects = objectsIn(text, tree, from, to);
	return objects.length ? nearestTo(at, objects) : null;
}

/** the whole thing the source holds at `at`. `wordless`: no word was pointed at, so a picture beside it is what was meant */
export function blockAt(text: string, tree: Tree, at: number, wordless: boolean): Range {
	const lineEnd = text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at);
	const inside = at + /^\s*/.exec(text.slice(at, lineEnd))![0].length;
	const own =
		around(tree, inside, (n) => isDrawing(text, n)) ??
		around(tree, inside, (n) => isFormula(text, n)) ??
		around(tree, inside, (n) => isTable(text, n));
	if (own) return { from: own.from, to: own.to };
	const object = wordless ? objectNear(text, tree, inside) : null;
	return object ?? captionAt(text, tree, inside) ?? paragraphAt(text, tree, inside);
}

/** what prints in a stretch of markup: its formulas, citations and the author's own macros, not a label or a \end */
function printedNodes(text: string, tree: Tree, from: number, to: number): { range: Range; display: boolean }[] {
	const out: { range: Range; display: boolean }[] = [];
	tree.iterate({
		from,
		to,
		enter(ref) {
			if (ref.from < from || ref.to > to) return;
			const { node } = ref;
			const display = isFormula(text, node);
			if (display || INLINE.has(node.name) || isDrawing(text, node)) {
				out.push({ range: { from: node.from, to: node.to }, display });
				return false;
			}
			if (node.name !== 'ControlWord') return;
			const word = text.slice(node.from + 1, node.to);
			const call = callAt(text, node.from);
			const roles = call?.args.flatMap((a) => rolesOf(a.arg)) ?? [];
			if (/^(?:label|vspace|hspace)/.test(word)) return;
			if (!call || roles.some((r) => r === 'citekey' || r === 'label' || r === 'graphic'))
				out.push({ range: { from: node.from, to: call?.end ?? groupsEnd(text, node) }, display: false });
		}
	});
	return out;
}

function groupsEnd(text: string, node: SyntaxNode): number {
	let end = node.to;
	for (let next = node.nextSibling; next?.name === 'Group' && next.from === end; next = next.nextSibling) end = next.to;
	return end;
}

/**
 * `range` without the markup at its ends that prints nothing. `first` and `last` bound its own letters; null for a
 * range of markup alone, which is then the displayed formula nearest to `near`, or null when several could be meant
 */
export function withoutSilentEnds(text: string, tree: Tree, range: Range, letters: Range | null, near: number | null): Range | null {
	if (!letters) {
		const printed = printedNodes(text, tree, range.from, range.to);
		const display = printed.filter((p) => p.display);
		const meant = display.length ? display : printed;
		if (display.length > 1) {
			if (near === null) return null;
			return nearestTo(
				near,
				display.map((d) => d.range)
			);
		}
		return meant.length ? { from: meant[0].range.from, to: meant[meant.length - 1].range.to } : null;
	}
	const head = printedNodes(text, tree, range.from, letters.from);
	const tail = printedNodes(text, tree, letters.to, range.to);
	return { from: head.length ? head[0].range.from : letters.from, to: tail.length ? tail[tail.length - 1].range.to : letters.to };
}
