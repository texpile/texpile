// comments in the sample paper's margin that say what to try, in place of a tour
import { buildAnchor } from '$lib/comments/anchorSearch';
import { openEvent } from '$lib/comments/log';
import { m } from '$lib/paraglide/messages';

const GUIDES: readonly { quote: string; body: () => string }[] = [
	{ quote: 'each of the three tasks', body: m.demo_guide_tikz },
	{ quote: 'Duis aute irure dolor', body: m.demo_guide_pdf },
	{ quote: 'sequi nesciunt', body: m.demo_guide_cite },
	{ quote: 'minimize the loss', body: m.demo_guide_equation },
	{ quote: 'takes gradient steps', body: m.demo_guide_algorithm },
	{ quote: 'Scores on the Three Tasks', body: m.demo_guide_table }
];

/** the session's comment log lines for the paper's text */
export function guideComments(file: string, text: string): string[] {
	const at = new Date().toISOString();
	return GUIDES.map(({ quote, body }, index) => {
		const from = text.indexOf(quote);
		const anchor = buildAnchor(text, from, from + quote.length);
		return JSON.stringify(openEvent({ id: `guide-${index}`, file, by: 'Texpile', body: body(), anchor, at }));
	});
}
