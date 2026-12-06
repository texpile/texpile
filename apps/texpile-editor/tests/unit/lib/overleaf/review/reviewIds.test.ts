import { describe, expect, it } from 'vitest';
import { buildAnchor } from '$lib/comments/anchor';
import { foldLog, openEvent, replyEvent, type CommentEvent } from '$lib/comments/log';
import { commentEvents } from '$lib/overleaf/review/reconcileComments';
import { overleafThreadIdOf, ReviewIds, revivedThreadId } from '$lib/overleaf/review/reviewIds';
import type { RemoteComment } from '$lib/overleaf/review/reviewTypes';

const TEXT = 'one two three';
const AT = '2026-12-01T00:00:00.000Z';
const mine = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const theirs = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const scope = { liveFiles: new Set(['main.tex']), listed: true };

function remote(id: string, ...messages: [string, string][]): RemoteComment {
	return {
		id,
		docId: 'doc',
		path: 'main.tex',
		from: 4,
		to: 7,
		resolved: false,
		resolvedBy: '',
		messages: messages.map(([messageId, content]) => ({ id: messageId, content, at: AT, by: 'Ann' }))
	};
}

function open(id: string, body: string): CommentEvent {
	return openEvent({ id, file: 'main.tex', by: 'Ann', body, anchor: buildAnchor(TEXT, 4, 7), at: AT });
}

// a fresh session over a log read from disk: nothing in memory
function reconcile(remoteThreads: RemoteComment[], events: CommentEvent[]): CommentEvent[] {
	const opened = new Set(events.flatMap((e) => (e.t === 'open' ? [e.id] : [])));
	return commentEvents(remoteThreads, foldLog(events), opened, new ReviewIds(), () => TEXT, AT, scope);
}

describe('thread ids', () => {
	it('keeps the id Overleaf gave and derives one from any other', () => {
		expect(overleafThreadIdOf(mine)).toBe(mine);
		expect(overleafThreadIdOf(revivedThreadId(mine))).toBe(mine);
		const made = overleafThreadIdOf('4f0c9b3e-1111-4222-8333-444455556666');
		expect(made).toMatch(/^[0-9a-f]{24}$/);
		expect(overleafThreadIdOf('4f0c9b3e-1111-4222-8333-444455556666')).toBe(made);
	});
});

describe('a reopened folder', () => {
	it('adds nothing for a thread it wrote itself, replies included', () => {
		const events = [open(mine, 'first'), replyEvent({ id: 'cccccccccccccccccccccccc', thread: mine, by: 'Me', body: 'second', at: AT })];
		expect(reconcile([remote(mine, ['m1', 'first'], ['m2', 'second'])], events)).toEqual([]);
	});

	it('finds a thread made from a uuid by the id it was sent under', () => {
		const uuid = '4f0c9b3e-1111-4222-8333-444455556666';
		expect(reconcile([remote(overleafThreadIdOf(uuid), ['m1', 'first'])], [open(uuid, 'first')])).toEqual([]);
	});

	it('drops a thread Overleaf lost while the folder was closed, and keeps one it never had', () => {
		const gone = reconcile([], [open(mine, 'first'), open('4f0c9b3e-1111-4222-8333-444455556666', 'local')]);
		expect(gone.map((e) => [e.t, 'thread' in e ? e.thread : ''])).toEqual([['delete', mine]]);
	});

	it('does not open a thread again that the log deleted', () => {
		const deleted: CommentEvent[] = [open(theirs, 'first'), { v: 1, t: 'delete', thread: theirs, by: 'Me', at: AT }];
		expect(reconcile([remote(theirs, ['m1', 'first'])], deleted)).toEqual([]);
	});

	it('takes a message Overleaf edited while closed as an edit, not a second message', () => {
		const events = reconcile(
			[remote(theirs, ['m1', 'first'], ['m2', 'changed'])],
			[open(theirs, 'first'), replyEvent({ id: 'm2', thread: theirs, by: 'Ann', body: 'old', at: AT })]
		);
		expect(events.map((e) => e.t)).toEqual(['edit']);
	});
});
