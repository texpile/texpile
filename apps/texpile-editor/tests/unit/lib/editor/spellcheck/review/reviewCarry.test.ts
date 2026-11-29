import { describe, expect, it } from 'vitest';
import { carriedReview, closestReviewed } from '$lib/editor/spellcheck/review/reviewCarry';
import { mergeReview, ownSpan } from '$lib/editor/spellcheck/review/reviewMerge';
import type { OwnFinding, ParagraphReview, ReviewTarget } from '$lib/editor/spellcheck/review/reviewTypes';

function target(linted: string): ReviewTarget {
	return { language: 'en', linted, matches: [], reading: () => ({ text: linted, toLinted: (offset, length) => ({ offset, length }) }) };
}

function finding(quote: string, replacement: string, at: number): OwnFinding {
	return { quote, replacement, at, kind: 'grammar', change: 'form', reason: '' };
}

function shownAfter(before: string, review: ParagraphReview, after: string): string[] {
	const ownSpans = review.own.map((own) => ownSpan(target(before).reading(), own));
	const closest = closestReviewed([{ context: '', linted: before, matches: [], review, ownSpans }], '', after)!;
	return mergeReview(target(after), carriedReview(closest.from, after, [], closest.edit), {}).map((m) =>
		after.slice(m.offset, m.offset + m.length)
	);
}

describe('carriedReview', () => {
	it('drops an accepted finding whose words are still inside the new ones', () => {
		const before = 'The costs increase every year and is true for the other cases.';
		const review = {
			verdicts: new Map(),
			own: [finding('increase', 'increases', 10), finding('is', 'is not', 34), finding('cases', 'case', 56)]
		};
		expect(shownAfter(before, review, before.replace('increase', 'increases'))).toEqual(['is', 'cases']);
		expect(shownAfter(before, review, before.replace('is true', 'is not true'))).toEqual(['increase', 'cases']);
	});
});
