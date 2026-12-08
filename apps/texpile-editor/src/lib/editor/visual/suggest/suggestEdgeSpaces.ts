// a space a suggestion puts at the very start or end of a block's words in its own version: the parse read it from the
// gap beside the block, which that version writes as a gap
import type { Node as PMNode } from 'prosemirror-model';
import type { Transform } from 'prosemirror-transform';
import { addedMark, removedMark, suggestionMarkOf } from './suggestSchema';

type Cut = { from: number; to: number };
type Run = { from: number; text: string | null; kind: 'added' | 'removed' | null; id: string | null };
type Kind = 'added' | 'removed';

function runsOf(block: PMNode, pos: number): Run[] {
	const runs: Run[] = [];
	block.forEach((child, offset) => {
		const m = suggestionMarkOf(child.marks);
		runs.push({ from: pos + 1 + offset, text: child.isText ? child.text! : null, kind: m?.kind ?? null, id: m?.id ?? null });
	});
	return runs;
}

function edgeCuts(runs: Run[], kind: Kind, out: Cut[]): void {
	const own = runs.filter((r) => r.kind !== (kind === 'added' ? 'removed' : 'added'));
	const first = own[0];
	const last = own[own.length - 1];
	if (first?.kind === kind && first.text) {
		const lead = first.text.length - first.text.trimStart().length;
		if (lead) out.push({ from: first.from, to: first.from + lead });
		if (lead === first.text.length) return;
	}
	if (last?.kind === kind && last.text) {
		const trail = last.text.length - last.text.trimEnd().length;
		if (trail) out.push({ from: last.from + last.text.length - trail, to: last.from + last.text.length });
	}
}

// at an edge of the words one version has (the run neither suggestion owns, a space parsed where two met)
function atEdge(runs: Run[], run: Run, other: Kind): boolean {
	const own = runs.filter((r) => r.kind !== other);
	return own[0] === run || own[own.length - 1] === run;
}

/** a bare space at an edge of one version only belongs to the other; at an edge of both it goes */
function looseSpaces(tr: Transform, runs: Run[], cuts: Cut[]): void {
	for (const run of runs) {
		if (run.kind || !run.text || /\S/.test(run.text)) continue;
		const edgeNew = atEdge(runs, run, 'removed');
		const edgeOld = atEdge(runs, run, 'added');
		if (edgeNew && edgeOld) cuts.push({ from: run.from, to: run.from + run.text.length });
		else if (edgeNew || edgeOld) {
			const kind: Kind = edgeNew ? 'removed' : 'added';
			const id = runs.find((r) => r.kind === kind)?.id ?? runs.find((r) => r.id)?.id;
			if (!id) continue;
			const schema = tr.doc.type.schema;
			tr.addMark(run.from, run.from + run.text.length, kind === 'removed' ? removedMark(schema, id) : addedMark(schema, id));
		}
	}
}

export function dropEdgeSpaces(tr: Transform): void {
	const cuts: Cut[] = [];
	tr.doc.descendants((node, pos) => {
		if (!node.isTextblock) return true;
		const runs = runsOf(node, pos);
		if (!runs.some((r) => r.kind)) return false;
		looseSpaces(tr, runs, cuts);
		const marked = runsOf(tr.doc.nodeAt(pos)!, pos);
		edgeCuts(marked, 'added', cuts);
		edgeCuts(marked, 'removed', cuts);
		return false;
	});
	for (const c of cuts.sort((a, b) => b.from - a.from)) tr.delete(c.from, c.to);
}
