import { describe, expect, it } from 'vitest';
import { buildAnchor } from '$lib/comments/anchorSearch';
import type { CommentThread } from '$lib/comments/log';
import { fitSuggestions } from '$lib/workspace/suggestions/suggestionFit';

const RECORDED = 'The kitchen Hal36 opens early.';
const NOW = 'The kitchen\n\nBen40 Hal36 opens early.';

function suggested(id: string, text: string, words: string): CommentThread {
	const at = text.indexOf(words);
	const message = { id, by: 'Hal', body: '', at: 'now' };
	return {
		id,
		file: 'main.tex',
		anchor: buildAnchor(text, at, at + words.length),
		restore: '',
		messages: [message]
	} as unknown as CommentThread;
}

function fit(threads: CommentThread[], atRest: boolean) {
	return fitSuggestions(threads, NOW, new Map(), { compares: true, caughtUp: false, drawnHere: new Set(), changed: new Set(), atRest });
}

describe('suggestions once typing has stopped', () => {
	it('places one recorded before somebody typed right beside it', () => {
		const threads = [suggested('a', RECORDED, 'Hal36 ')];
		expect([...fit(threads, false).lost]).toEqual(['a']);
		expect(fit(threads, true).kept.map((s) => NOW.slice(s.from, s.to))).toEqual(['Hal36 ']);
	});

	it('gives up one that lies inside another', () => {
		const r = fit([suggested('in', NOW, 'Ben40'), suggested('whole', NOW, 'Ben40 Hal36 ')], true);
		expect([r.kept.map((s) => s.id), r.covered]).toEqual([['whole'], ['in']]);
	});

	it('keeps both of two that share the space between them', () => {
		const r = fit([suggested('ben', NOW, 'Ben40 '), suggested('hal', NOW, ' Hal36 ')], true);
		expect(r.kept.map((s) => [s.id, NOW.slice(s.from, s.to)])).toEqual([
			['ben', 'Ben40 '],
			['hal', 'Hal36 ']
		]);
	});
});
