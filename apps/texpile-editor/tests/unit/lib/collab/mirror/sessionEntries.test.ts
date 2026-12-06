import { expect, it } from 'vitest';
import { changesBetween, entriesOfSession, type SessionFile } from '$lib/collab/mirror/sessionEntries';

const text = (rel: string, name = `f:${rel}`): SessionFile => ({ rel, kind: 'text', size: 1, text: name, rev: 0 });
const binary = (rel: string, hash?: string): SessionFile => ({ rel, kind: 'binary', size: 1, text: '', rev: 1, hash });

it("leaves out the host's compile output and a binary the host has not hashed yet", () => {
	const entries = entriesOfSession(
		[text('main.tex'), binary('main.pdf', 'a'), binary('main.aux', 'b'), binary('figures/plot.png'), binary('figures/fig.pdf', 'c')],
		[],
		true
	);
	expect(entries.map((e) => e.path).sort()).toEqual(['figures', 'figures/fig.pdf', 'main.tex']);
});

it('reports a moved text as a move and a moved folder after the files that left it', () => {
	const before = entriesOfSession([text('a/one.tex', 't1'), binary('a/img.png', 'h')], [], true);
	const after = entriesOfSession([text('b/one.tex', 't1'), binary('b/img.png', 'h')], [], true);
	const changes = changesBetween(before, after).map((c) => `${c.type}:${c.entry.path}`);
	expect(changes[0]).toBe('added:b');
	expect(changes).toContain('moved:b/one.tex');
	expect(changes.slice(-1)).toEqual(['removed:a']);
});

it('takes a changed binary of a host that gives no hash as a replaced file', () => {
	const before = entriesOfSession([{ ...binary('img.png'), rev: 1 }], [], false);
	const after = entriesOfSession([{ ...binary('img.png'), rev: 2 }], [], false);
	expect(changesBetween(before, after).map((c) => c.type)).toEqual(['added', 'removed']);
	expect(changesBetween(before, before)).toEqual([]);
});

it("leaves out the host's compile output folder but keeps a figure PDF", () => {
	const entries = entriesOfSession(
		[
			text('main.tex'),
			binary('output/main.pdf', 'a'),
			binary('build/paper.pdf', 'b'),
			binary('build/paper.log', 'c'),
			binary('figures/plot.pdf', 'd')
		],
		[],
		true
	);
	expect(entries.map((e) => e.path).sort()).toEqual(['figures', 'figures/plot.pdf', 'main.tex']);
});
