// An accepted suggestion keeps the marks of the words it replaces, and a formula the model wrote as $x$ goes in as math
import { convertLatexToTypst } from 'mathlive';
import { Fragment, type Node as PmNode, type Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { TextSelection } from 'prosemirror-state';
import { INLINE_MATH } from '$lib/editor/paste/pastedDollarMath';
import { schemaMathSyntax } from '$lib/editor/paste/pastedMath';

// the model writes LaTeX whatever the document; plain letters read the same in Typst
function mathSource(schema: Schema, latex: string): string {
	if (schemaMathSyntax(schema) !== 'typst' || !/[\\{]/.test(latex)) return latex;
	try {
		return convertLatexToTypst(latex);
	} catch {
		return latex;
	}
}

function suggestionNodes(state: EditorState, from: number, value: string, withMath: boolean): PmNode[] {
	const { schema } = state;
	const marks = state.doc.nodeAt(from)?.marks ?? state.doc.resolve(from).marks();
	const math = withMath ? schema.nodes.inline_math : undefined;
	const out: PmNode[] = [];
	let at = 0;
	for (const found of math ? value.matchAll(INLINE_MATH) : []) {
		if (found.index > at) out.push(schema.text(value.slice(at, found.index), marks));
		const source = mathSource(schema, found[1] ?? found[2]);
		out.push(math!.create(null, schema.text(source), math!.allowedMarks(marks)));
		at = found.index + found[0].length;
	}
	if (at < value.length) out.push(schema.text(value.slice(at), marks));
	return out;
}

/** replaces [from, to) with a suggestion and selects what went in */
export function replaceWithSuggestion(state: EditorState, from: number, to: number, value: string): Transaction {
	const $from = state.doc.resolve(from);
	let nodes = suggestionNodes(state, from, value, true);
	if (!$from.parent.canReplace($from.index(), state.doc.resolve(to).index(), Fragment.from(nodes)))
		nodes = suggestionNodes(state, from, value, false);
	const tr = state.tr.replaceWith(from, to, nodes);
	const end = from + nodes.reduce((size, node) => size + node.nodeSize, 0);
	return tr.setSelection(TextSelection.create(tr.doc, from, end));
}
