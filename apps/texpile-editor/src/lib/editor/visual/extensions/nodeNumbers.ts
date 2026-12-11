// the numbers a language hands a node view on its decorations, which the view draws as given
import type { Node as PMNode } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from 'prosemirror-transform';
import { Decoration, type DecorationSet } from 'prosemirror-view';

/** null when the language hands none, and the view counts them itself */
export function compiledNumbersOf(decorations: readonly Decoration[]): string[] | null {
	for (const d of decorations) if (Array.isArray(d.spec.numbers)) return d.spec.numbers as string[];
	return null;
}

/** a transaction meta: the numbers are counted again in a task of their own, after a change too big to count with it */
export const COUNT_LATER = 'numbers-count-later';

function onlyText(fragment: PMNode['content']): boolean {
	return fragment.content.every((n) => n.isText);
}

/** the change only typed or deleted words inside one paragraph, which moves no number */
export function typedInParagraph(tr: Transaction): boolean {
	return tr.steps.every((step, i) => {
		const doc = tr.docs[i];
		// Suggesting marks what was typed or struck
		if (step instanceof AddMarkStep || step instanceof RemoveMarkStep) {
			const $from = doc.resolve(step.from);
			return $from.parent.type.name === 'paragraph' && $from.sameParent(doc.resolve(step.to));
		}
		if (!(step instanceof ReplaceStep) || !onlyText(step.slice.content)) return false;
		const $from = doc.resolve(step.from);
		return (
			$from.parent.type.name === 'paragraph' && $from.sameParent(doc.resolve(step.to)) && onlyText(doc.slice(step.from, step.to).content)
		);
	});
}

/** the set mapped through `tr`, a block rebuilt in place keeping its number until the next count */
export function numbersKeptOnRebuilt(set: DecorationSet, tr: Transaction): DecorationSet {
	const mapped = set.map(tr.mapping, tr.doc);
	const kept = new Set(mapped.find().map((d) => d.spec));
	const lost = set.find().filter((d) => !kept.has(d.spec));
	const carried: Decoration[] = [];
	const taken = new Set<number>();
	for (const d of lost) {
		const was = tr.before.nodeAt(d.from);
		if (!was || was.nodeSize !== d.to - d.from) continue;
		let at = -1;
		tr.doc.nodesBetween(tr.mapping.map(d.from, -1), tr.mapping.map(d.to, 1), (node, pos) => {
			if (at < 0 && node.type === was.type && !taken.has(pos)) at = pos;
			return at < 0;
		});
		if (at < 0) continue;
		taken.add(at);
		const attrs = (d as unknown as { type: { attrs: Record<string, string> } }).type.attrs;
		carried.push(Decoration.node(at, at + tr.doc.nodeAt(at)!.nodeSize, attrs, d.spec));
	}
	return carried.length ? mapped.add(tr.doc, carried) : mapped;
}
