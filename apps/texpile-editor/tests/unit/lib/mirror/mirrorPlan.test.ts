import { describe, expect, it } from 'vitest';
import { planMirror, type RecordedEntry } from '$lib/mirror/mirrorPlan';
import type { RemoteEntry } from '$lib/mirror/mirrorRemote';

function plan(remote: RemoteEntry[], recorded: [string, RecordedEntry][], local: [string, 'file' | 'dir'][], extra = {}) {
	return planMirror({
		remote,
		recorded: new Map(recorded),
		local: new Map(local),
		localHashes: new Map(),
		changedLocally: new Set(),
		...extra
	});
}

describe('planMirror', () => {
	it('takes a rename made on the remote while the folder was closed as a move, not a delete and a download', () => {
		const actions = plan(
			[{ id: 'd1', kind: 'doc', path: 'chapters/intro.tex' }],
			[['d1', { kind: 'doc', path: 'intro.tex' }]],
			[
				['intro.tex', 'file'],
				['chapters', 'dir']
			]
		);
		expect(actions[0]).toEqual({ do: 'moveLocal', from: 'intro.tex', to: 'chapters/intro.tex' });
		expect(actions).toContainEqual({ do: 'bind', entry: { id: 'd1', kind: 'doc', path: 'chapters/intro.tex' } });
		expect(actions.some((a) => a.do === 'removeRemote' || a.do === 'fetch')).toBe(false);
	});

	it('keeps edits made on either side while apart: the changed side wins, both changed keeps the local copy', () => {
		const remote: RemoteEntry[] = [
			{ id: 'a', kind: 'file', path: 'a.png', hash: 'A1' },
			{ id: 'b', kind: 'file', path: 'b.png', hash: 'B2' },
			{ id: 'c', kind: 'file', path: 'c.png', hash: 'C2' }
		];
		const actions = plan(
			remote,
			[
				['a', { kind: 'file', path: 'a.png', hash: 'A1' }],
				['b', { kind: 'file', path: 'b.png', hash: 'B1' }],
				['c', { kind: 'file', path: 'c.png', hash: 'C1' }]
			],
			[
				['a.png', 'file'],
				['b.png', 'file'],
				['c.png', 'file']
			],
			{
				localHashes: new Map([
					['a.png', 'A2'],
					['b.png', 'B1'],
					['c.png', 'C3']
				])
			}
		);
		expect(actions).toContainEqual({ do: 'upload', path: 'a.png', kind: 'file' });
		expect(actions).toContainEqual({ do: 'fetch', entry: remote[1] });
		expect(actions).toContainEqual({ do: 'fetch', entry: remote[2], keepLocal: true });
	});

	it('deletes on the remote only what was synced before, and keeps a file the remote deleted after a local edit', () => {
		const kept: RemoteEntry = { id: 'k', kind: 'doc', path: 'kept.tex' };
		const fresh: RemoteEntry = { id: 'n', kind: 'doc', path: 'new.tex' };
		const actions = plan(
			[kept, fresh],
			[
				['k', { kind: 'doc', path: 'kept.tex' }],
				['x', { kind: 'doc', path: 'gone.tex' }],
				['y', { kind: 'doc', path: 'edited.tex' }]
			],
			[
				['gone.tex', 'file'],
				['edited.tex', 'file'],
				['mine.tex', 'file']
			],
			{ changedLocally: new Set(['edited.tex']) }
		);
		expect(actions).toContainEqual({ do: 'removeRemote', entry: kept });
		expect(actions).toContainEqual({ do: 'fetch', entry: fresh });
		expect(actions).toContainEqual({ do: 'removeLocal', path: 'gone.tex' });
		expect(actions).toContainEqual({ do: 'upload', path: 'edited.tex', kind: 'file' });
		expect(actions).toContainEqual({ do: 'upload', path: 'mine.tex', kind: 'file' });
	});

	it('keeps a file as it is when the remote gives no hash for it', () => {
		const entry: RemoteEntry = { id: 'p', kind: 'file', path: 'figures/plot.png' };
		const actions = plan([entry], [['p', { kind: 'file', path: 'figures/plot.png' }]], [['figures/plot.png', 'file']], {
			localHashes: new Map([['figures/plot.png', 'abc']])
		});
		expect(actions).toEqual([{ do: 'record', entry }]);
	});
});

describe('planMirror after a move outside the app', () => {
	it('moves the remote entry to the new path instead of deleting it and uploading a copy', () => {
		const entry: RemoteEntry = { id: 'p1', kind: 'file', path: 'figs/a.png', hash: 'H' };
		const actions = plan(
			[entry],
			[['p1', { kind: 'file', path: 'figs/a.png', hash: 'H' }]],
			[
				['images', 'dir'],
				['images/a.png', 'file']
			],
			{ movedLocally: new Map([['images/a.png', 'p1']]) }
		);
		expect(actions).toContainEqual({ do: 'moveRemote', entry, to: 'images/a.png' });
		expect(actions).toContainEqual({ do: 'upload', path: 'images', kind: 'dir' });
		expect(actions.some((a) => a.do === 'removeRemote' || (a.do === 'upload' && a.kind === 'file'))).toBe(false);
	});
});
