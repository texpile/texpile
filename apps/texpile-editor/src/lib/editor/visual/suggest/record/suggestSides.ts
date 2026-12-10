// title blocks write into the preamble: a suggestion is read off its own side of \begin{document}
import type { Node as PMNode } from 'prosemirror-model';
import type { SourceMap } from '../../sourceSpans';
import { isPreambleTitle } from '$lib/workspace/preambleTitles';
import type { WrittenVersion } from './suggestEntries';

type Range = { from: number; to: number };

// runs of title blocks side by side
function titleRangesOf(doc: PMNode): Range[] {
	const out: Range[] = [];
	doc.forEach((node, pos) => {
		if (!isPreambleTitle(node)) return;
		const last = out[out.length - 1];
		if (last?.to === pos) last.to = pos + node.nodeSize;
		else out.push({ from: pos, to: pos + node.nodeSize });
	});
	return out;
}

function within(ranges: Range[], from: number, to: number): boolean {
	return ranges.some((r) => r.from <= from && to <= r.to);
}

function sideOf(map: SourceMap, titles: Range[], title: boolean): SourceMap {
	function keep(s: { pmFrom: number; pmTo: number }): boolean {
		return within(titles, s.pmFrom, s.pmTo) === title;
	}
	return { leaves: map.leaves.filter(keep), blocks: map.blocks.filter(keep), inner: map.inner };
}

/** the two versions read on one side, and whether it is the title blocks' */
export type Side = { now: WrittenVersion; was: WrittenVersion; title: boolean };

/** the versions a stretch of `doc` is read off: with title blocks, only the maps' runs on the stretch's side */
export function versionsBySide(doc: PMNode, now: WrittenVersion, was: WrittenVersion): (from: number, to: number) => Side {
	const titles = titleRangesOf(doc);
	if (!titles.length) return () => ({ now, was, title: false });
	const sides = [false, true].map((title) => ({
		now: { text: now.text, map: sideOf(now.map, titles, title) },
		was: { text: was.text, map: sideOf(was.map, titles, title) },
		title
	}));
	return (from, to) => sides[within(titles, from, to) ? 1 : 0];
}

/** a command put in or taken out between others: its lines whole, from a line start */
export function slideToLine(old: string, fresh: string, head: number, tail: number): [number, number] {
	const gone = head + tail === fresh.length ? old : head + tail === old.length ? fresh : null;
	if (!gone) return [head, tail];
	let shift = 0;
	while (head - shift > 0 && gone[head - shift - 1] !== '\n' && gone[head - shift - 1] === gone[gone.length - tail - shift - 1]) shift++;
	return [head - shift, tail + shift];
}
