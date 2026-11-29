// What Refine asks the agent for new text at the caret, and how the answer goes in there
import { fileFormat, HANDOFF_RULE } from './refinePrompt';

export type WriteRequest = { ask: string; path: string; before: string; after: string };

/** an empty line takes whole paragraphs; anywhere else the text continues at the caret */
function onEmptyLine(before: string, after: string): boolean {
	return /(^|\n)[ \t]*$/.test(before) && /^[ \t]*(\n|$)/.test(after);
}

export function writePrompt(r: WriteRequest): { system: string; request: string } {
	const format = fileFormat(r.path);
	const file = format.extension ? `a ${format.name} file (.${format.extension})` : `a ${format.name} file`;
	const system = [
		`You are writing new text into ${file} at the author's cursor. The request names the task, then gives the text before and after the cursor.`,
		`Reply with the new text only, written in ${format.name}: no explanation, no quotation marks, no code fence.`,
		onEmptyLine(r.before, r.after)
			? 'The cursor is on an empty line, so the reply is one or more whole paragraphs.'
			: 'The cursor is inside the text, so the reply continues it right at the cursor.',
		'Never describe the text or say where it goes.',
		'Cite only keys the document already cites or the author names, and never invent a number or a result.',
		"Match the author's voice and the spelling conventions the document uses.",
		`A list is ${format.list}.`,
		...HANDOFF_RULE
	].join('\n');
	const request = [
		r.ask,
		'',
		'Text before the cursor, for context only:',
		'<<<',
		r.before,
		'>>>',
		'',
		'Text after the cursor, for context only:',
		'<<<',
		r.after,
		'>>>'
	].join('\n');
	return { system, request };
}

const CLOSING = /^[,.;:!?)\]}]/;

function newlinesIn(edge: string): number {
	return (edge.match(/\n/g) ?? []).length;
}

/** what goes between `before` and new text: the newlines that make a blank line, or a space between two words */
function gapBefore(before: string, body: string, paragraph: boolean): string {
	if (paragraph) return before ? '\n'.repeat(Math.max(0, 2 - newlinesIn(/\n*[ \t]*$/.exec(before)![0]))) : '';
	return /\S$/.test(before) && !CLOSING.test(body) ? ' ' : '';
}

function gapAfter(after: string, paragraph: boolean): string {
	if (paragraph) return after ? '\n'.repeat(Math.max(0, 2 - newlinesIn(/^[ \t]*\n*/.exec(after)![0]))) : '';
	return /^\S/.test(after) && !CLOSING.test(after) ? ' ' : '';
}

/** the answer as text to insert between `before` and `after`: a paragraph set off by blank lines, or words spaced into the line */
export function writtenText(answer: string, before: string, after: string): string {
	const fence = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(answer);
	const body = (fence ? fence[1] : answer).trim();
	if (!body) return '';
	const paragraph = onEmptyLine(before, after);
	return gapBefore(before, body, paragraph) + body + gapAfter(after, paragraph);
}
